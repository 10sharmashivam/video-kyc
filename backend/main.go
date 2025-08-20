package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
	"github.com/redis/go-redis/v9"
	"github.com/sirupsen/logrus"
	"github.com/spf13/viper"
)

// Configuration
type Config struct {
	Server   ServerConfig   `mapstructure:"server"`
	Redis    RedisConfig    `mapstructure:"redis"`
	AI       AIConfig       `mapstructure:"ai"`
	LogLevel string         `mapstructure:"log_level"`
}

type ServerConfig struct {
	Port         string        `mapstructure:"port"`
	ReadTimeout  time.Duration `mapstructure:"read_timeout"`
	WriteTimeout time.Duration `mapstructure:"write_timeout"`
	IdleTimeout  time.Duration `mapstructure:"idle_timeout"`
}

type RedisConfig struct {
	Addr     string `mapstructure:"addr"`
	Password string `mapstructure:"password"`
	DB       int    `mapstructure:"db"`
}

type AIConfig struct {
	URL string `mapstructure:"url"`
}

// KYC Session
type KYCSession struct {
	ID          string                 `json:"id"`
	UserID      string                 `json:"user_id"`
	Status      string                 `json:"status"`
	CurrentStep int                    `json:"current_step"`
	Steps       []KYCStep             `json:"steps"`
	CreatedAt   time.Time             `json:"created_at"`
	UpdatedAt   time.Time             `json:"updated_at"`
	Metadata    map[string]interface{} `json:"metadata"`
}

type KYCStep struct {
	ID          int    `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Status      string `json:"status"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
}

// WebSocket message types
type WSMessage struct {
	Type    string      `json:"type"`
	Data    interface{} `json:"data"`
	Session string      `json:"session_id"`
}

type VideoFrame struct {
	Frame       string `json:"frame"`        // base64 encoded
	Timestamp   int64  `json:"timestamp"`
	SessionID   string `json:"session_id"`
	FrameNumber int    `json:"frame_number"`
}

type FaceAnalysisResult struct {
	FaceDetected      bool    `json:"face_detected"`
	FaceCentered      bool    `json:"face_centered"`
	HeadPoseDetected  bool    `json:"head_pose_detected"`
	AccessoriesRemoved bool   `json:"accessories_removed"`
	LivenessDetected  bool    `json:"liveness_detected"`
	Confidence        float64 `json:"confidence"`
	Timestamp         int64   `json:"timestamp"`
	FaceBox           *FaceBox `json:"face_box,omitempty"`
	HeadPose          *HeadPose `json:"head_pose,omitempty"`
	Accessories       *Accessories `json:"accessories,omitempty"`
}

type FaceBox struct {
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
}

type HeadPose struct {
	Yaw   float64 `json:"yaw"`
	Pitch float64 `json:"pitch"`
	Roll  float64 `json:"roll"`
}

type Accessories struct {
	Glasses    bool `json:"glasses"`
	Hat        bool `json:"hat"`
	Mask       bool `json:"mask"`
	Sunglasses bool `json:"sunglasses"`
}

// Application
type App struct {
	config     *Config
	router     *gin.Engine
	redis      *redis.Client
	upgrader   websocket.Upgrader
	sessions   map[string]*KYCSession
	clients    map[string]*websocket.Conn
	logger     *logrus.Logger
}

// NewApp creates a new application instance
func NewApp(config *Config) *App {
	// Initialize logger
	logger := logrus.New()
	logger.SetFormatter(&logrus.JSONFormatter{})
	
	if level, err := logrus.ParseLevel(config.LogLevel); err == nil {
		logger.SetLevel(level)
	}

	// Initialize Redis
	rdb := redis.NewClient(&redis.Options{
		Addr:     config.Redis.Addr,
		Password: config.Redis.Password,
		DB:       config.Redis.DB,
	})

	// Test Redis connection
	ctx := context.Background()
	if err := rdb.Ping(ctx).Err(); err != nil {
		logger.Warnf("Failed to connect to Redis: %v", err)
	}

	// Initialize WebSocket upgrader
	upgrader := websocket.Upgrader{
		CheckOrigin: func(r *http.Request) bool {
			return true // Allow all origins for development
		},
	}

	app := &App{
		config:   config,
		redis:    rdb,
		upgrader: upgrader,
		sessions: make(map[string]*KYCSession),
		clients:  make(map[string]*websocket.Conn),
		logger:   logger,
	}

	// Initialize router
	app.setupRouter()

	return app
}

// setupRouter configures the Gin router
func (app *App) setupRouter() {
	app.router = gin.Default()

	// CORS middleware
	app.router.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"*"},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
	}))

	// Health check
	app.router.GET("/health", app.healthCheck)

	// API routes
	api := app.router.Group("/api")
	{
		kyc := api.Group("/kyc")
		{
			kyc.POST("/start", app.startKYCSession)
			kyc.GET("/status/:sessionId", app.getKYCStatus)
			kyc.POST("/verify", app.verifyKYC)
			kyc.DELETE("/:sessionId", app.deleteKYCSession)
		}
	}

	// WebSocket endpoint
	app.router.GET("/ws/kyc/:sessionId", app.handleWebSocket)
}

// healthCheck handles health check requests
func (app *App) healthCheck(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status":    "healthy",
		"timestamp": time.Now().Unix(),
		"service":   "video-kyc-backend",
	})
}

// startKYCSession starts a new KYC session
func (app *App) startKYCSession(c *gin.Context) {
	var req struct {
		UserID string `json:"user_id" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Generate session ID
	sessionID := generateSessionID()
	
	// Create KYC session
	session := &KYCSession{
		ID:          sessionID,
		UserID:      req.UserID,
		Status:      "active",
		CurrentStep: 0,
		Steps: []KYCStep{
			{ID: 1, Title: "Face Detection", Description: "Position your face in the center", Status: "pending"},
			{ID: 2, Title: "Head Movement", Description: "Turn your head left and right", Status: "pending"},
			{ID: 3, Title: "Accessory Removal", Description: "Remove glasses, hats, or masks", Status: "pending"},
			{ID: 4, Title: "Liveness Check", Description: "Blink and make natural movements", Status: "pending"},
			{ID: 5, Title: "Verification", Description: "Final verification", Status: "pending"},
		},
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
		Metadata:  make(map[string]interface{}),
	}

	// Store session
	app.sessions[sessionID] = session
	
	// Store in Redis
	app.storeSessionInRedis(session)

	app.logger.Infof("Started KYC session: %s for user: %s", sessionID, req.UserID)

	c.JSON(http.StatusOK, gin.H{
		"session_id": sessionID,
		"status":     "started",
		"message":    "KYC session started successfully",
	})
}

// getKYCStatus returns the status of a KYC session
func (app *App) getKYCStatus(c *gin.Context) {
	sessionID := c.Param("sessionId")
	
	session, exists := app.sessions[sessionID]
	if !exists {
		c.JSON(http.StatusNotFound, gin.H{"error": "Session not found"})
		return
	}

	c.JSON(http.StatusOK, session)
}

// verifyKYC handles KYC verification
func (app *App) verifyKYC(c *gin.Context) {
	var req struct {
		SessionID string `json:"session_id" binding:"required"`
		Step      int    `json:"step" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	session, exists := app.sessions[req.SessionID]
	if !exists {
		c.JSON(http.StatusNotFound, gin.H{"error": "Session not found"})
		return
	}

	// Update step status
	if req.Step >= 0 && req.Step < len(session.Steps) {
		now := time.Now()
		session.Steps[req.Step].Status = "completed"
		session.Steps[req.Step].CompletedAt = &now
		session.CurrentStep = req.Step + 1
		session.UpdatedAt = now

		// Check if all steps are completed
		allCompleted := true
		for _, step := range session.Steps {
			if step.Status != "completed" {
				allCompleted = false
				break
			}
		}

		if allCompleted {
			session.Status = "completed"
		}

		// Update in Redis
		app.storeSessionInRedis(session)
	}

	c.JSON(http.StatusOK, gin.H{
		"session_id": req.SessionID,
		"step":       req.Step,
		"status":     "updated",
	})
}

// deleteKYCSession deletes a KYC session
func (app *App) deleteKYCSession(c *gin.Context) {
	sessionID := c.Param("sessionId")
	
	if _, exists := app.sessions[sessionID]; exists {
		delete(app.sessions, sessionID)
		
		// Remove from Redis
		app.redis.Del(context.Background(), "session:"+sessionID)
		
		// Close WebSocket connection if exists
		if client, exists := app.clients[sessionID]; exists {
			client.Close()
			delete(app.clients, sessionID)
		}

		app.logger.Infof("Deleted KYC session: %s", sessionID)
	}

	c.JSON(http.StatusOK, gin.H{"message": "Session deleted successfully"})
}

// handleWebSocket handles WebSocket connections
func (app *App) handleWebSocket(c *gin.Context) {
	sessionID := c.Param("sessionId")
	
	// Check if session exists
	if _, exists := app.sessions[sessionID]; !exists {
		c.JSON(http.StatusNotFound, gin.H{"error": "Session not found"})
		return
	}

	// Upgrade to WebSocket
	conn, err := app.upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		app.logger.Errorf("Failed to upgrade connection: %v", err)
		return
	}
	defer conn.Close()

	// Store client connection
	app.clients[sessionID] = conn
	defer func() {
		delete(app.clients, sessionID)
	}()

	app.logger.Infof("WebSocket connected for session: %s", sessionID)

	// Handle WebSocket messages
	for {
		messageType, message, err := conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				app.logger.Errorf("WebSocket error: %v", err)
			}
			break
		}

		// Handle message
		if messageType == websocket.TextMessage {
			app.handleWebSocketMessage(sessionID, message)
		}
	}
}

// handleWebSocketMessage processes WebSocket messages
func (app *App) handleWebSocketMessage(sessionID string, message []byte) {
	var wsMsg WSMessage
	if err := json.Unmarshal(message, &wsMsg); err != nil {
		app.logger.Errorf("Failed to unmarshal WebSocket message: %v", err)
		return
	}

	switch wsMsg.Type {
	case "video_frame":
		app.handleVideoFrame(sessionID, wsMsg.Data)
	case "ping":
		app.sendPong(sessionID)
	default:
		app.logger.Warnf("Unknown message type: %s", wsMsg.Type)
	}
}

// handleVideoFrame processes video frames
func (app *App) handleVideoFrame(sessionID string, data interface{}) {
	// Convert data to VideoFrame
	frameData, err := json.Marshal(data)
	if err != nil {
		app.logger.Errorf("Failed to marshal frame data: %v", err)
		return
	}

	var frame VideoFrame
	if err := json.Unmarshal(frameData, &frame); err != nil {
		app.logger.Errorf("Failed to unmarshal frame data: %v", err)
		return
	}

	// Store frame in Redis for processing
	app.storeFrameInRedis(sessionID, &frame)

	// Send frame to AI backend for analysis
	go app.sendFrameToAI(sessionID, &frame)
}

// sendFrameToAI sends video frame to AI backend for analysis
func (app *App) sendFrameToAI(sessionID string, frame *VideoFrame) {
	// In a real implementation, you would send the frame to your AI backend
	// For now, we'll simulate the analysis
	
	// Simulate AI processing delay
	time.Sleep(100 * time.Millisecond)
	
	// Create mock analysis result
	analysis := &FaceAnalysisResult{
		FaceDetected:      true,
		FaceCentered:      true,
		HeadPoseDetected:  true,
		AccessoriesRemoved: true,
		LivenessDetected:  true,
		Confidence:        0.85,
		Timestamp:         time.Now().Unix(),
		FaceBox: &FaceBox{
			X:      100.0,
			Y:      100.0,
			Width:  200.0,
			Height: 200.0,
		},
		HeadPose: &HeadPose{
			Yaw:   0.0,
			Pitch: 0.0,
			Roll:  0.0,
		},
		Accessories: &Accessories{
			Glasses:    false,
			Hat:        false,
			Mask:       false,
			Sunglasses: false,
		},
	}

	// Send analysis result back to client
	app.sendAnalysisResult(sessionID, analysis)
}

// sendAnalysisResult sends face analysis result to WebSocket client
func (app *App) sendAnalysisResult(sessionID string, analysis *FaceAnalysisResult) {
	client, exists := app.clients[sessionID]
	if !exists {
		return
	}

	response := WSMessage{
		Type: "face_analysis",
		Data: analysis,
	}

	responseData, err := json.Marshal(response)
	if err != nil {
		app.logger.Errorf("Failed to marshal analysis response: %v", err)
		return
	}

	if err := client.WriteMessage(websocket.TextMessage, responseData); err != nil {
		app.logger.Errorf("Failed to send analysis result: %v", err)
	}
}

// sendPong sends pong response to client
func (app *App) sendPong(sessionID string) {
	client, exists := app.clients[sessionID]
	if !exists {
		return
	}

	response := WSMessage{
		Type: "pong",
		Data: gin.H{"timestamp": time.Now().Unix()},
	}

	responseData, err := json.Marshal(response)
	if err != nil {
		app.logger.Errorf("Failed to marshal pong response: %v", err)
		return
	}

	if err := client.WriteMessage(websocket.TextMessage, responseData); err != nil {
		app.logger.Errorf("Failed to send pong: %v", err)
	}
}

// storeSessionInRedis stores KYC session in Redis
func (app *App) storeSessionInRedis(session *KYCSession) {
	ctx := context.Background()
	sessionData, err := json.Marshal(session)
	if err != nil {
		app.logger.Errorf("Failed to marshal session: %v", err)
		return
	}

	key := "session:" + session.ID
	app.redis.Set(ctx, key, sessionData, 24*time.Hour)
}

// storeFrameInRedis stores video frame in Redis
func (app *App) storeFrameInRedis(sessionID string, frame *VideoFrame) {
	ctx := context.Background()
	frameData, err := json.Marshal(frame)
	if err != nil {
		app.logger.Errorf("Failed to marshal frame: %v", err)
		return
	}

	key := fmt.Sprintf("frame:%s:%d", sessionID, frame.FrameNumber)
	app.redis.Set(ctx, key, frameData, 1*time.Hour)
}

// generateSessionID generates a unique session ID
func generateSessionID() string {
	return fmt.Sprintf("kyc_%d_%s", time.Now().Unix(), randomString(8))
}

// randomString generates a random string of specified length
func randomString(length int) string {
	const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	b := make([]byte, length)
	for i := range b {
		b[i] = charset[time.Now().UnixNano()%int64(len(charset))]
	}
	return string(b)
}

// loadConfig loads configuration from file and environment
func loadConfig() (*Config, error) {
	viper.SetConfigName("config")
	viper.SetConfigType("yaml")
	viper.AddConfigPath(".")
	viper.AddConfigPath("./config")

	// Set defaults
	viper.SetDefault("server.port", "8080")
	viper.SetDefault("server.read_timeout", "30s")
	viper.SetDefault("server.write_timeout", "30s")
	viper.SetDefault("server.idle_timeout", "120s")
	viper.SetDefault("redis.addr", "localhost:6379")
	viper.SetDefault("redis.db", 0)
	viper.SetDefault("ai.url", "http://localhost:8000")
	viper.SetDefault("log_level", "info")

	// Read from file
	if err := viper.ReadInConfig(); err != nil {
		if _, ok := err.(viper.ConfigFileNotFoundError); !ok {
			return nil, err
		}
	}

	// Read from environment
	viper.AutomaticEnv()

	var config Config
	if err := viper.Unmarshal(&config); err != nil {
		return nil, err
	}

	return &config, nil
}

func main() {
	// Load configuration
	config, err := loadConfig()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	// Create application
	app := NewApp(config)

	// Create server
	srv := &http.Server{
		Addr:         ":" + config.Server.Port,
		Handler:      app.router,
		ReadTimeout:  config.Server.ReadTimeout,
		WriteTimeout: config.Server.WriteTimeout,
		IdleTimeout:  config.Server.IdleTimeout,
	}

	// Start server in goroutine
	go func() {
		app.logger.Infof("Starting server on port %s", config.Server.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			app.logger.Fatalf("Failed to start server: %v", err)
		}
	}()

	// Wait for interrupt signal
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	app.logger.Info("Shutting down server...")

	// Graceful shutdown
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		app.logger.Fatal("Server forced to shutdown:", err)
	}

	app.logger.Info("Server exited")
}
