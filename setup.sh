#!/bin/bash

# Video KYC System Setup Script
# This script sets up and runs the entire Video KYC system

set -e

echo "🚀 Setting up Video KYC System..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if Docker is installed
check_docker() {
    if ! command -v docker &> /dev/null; then
        print_error "Docker is not installed. Please install Docker first."
        exit 1
    fi
    
    if ! command -v docker-compose &> /dev/null; then
        print_error "Docker Compose is not installed. Please install Docker Compose first."
        exit 1
    fi
    
    print_success "Docker and Docker Compose are installed"
}

# Check if required ports are available
check_ports() {
    local ports=("3000" "8000" "8080" "6379")
    
    for port in "${ports[@]}"; do
        if lsof -Pi :$port -sTCP:LISTEN -t >/dev/null 2>&1; then
            print_warning "Port $port is already in use. Please free up this port."
            exit 1
        fi
    done
    
    print_success "All required ports are available"
}

# Setup frontend
setup_frontend() {
    print_status "Setting up React frontend..."
    
    cd frontend
    
    # Install dependencies
    if [ ! -d "node_modules" ]; then
        print_status "Installing frontend dependencies..."
        npm install
    fi
    
    cd ..
    print_success "Frontend setup completed"
}

# Setup AI backend
setup_ai_backend() {
    print_status "Setting up Python AI backend..."
    
    cd ai-backend
    
    # Create virtual environment if it doesn't exist
    if [ ! -d "venv" ]; then
        print_status "Creating Python virtual environment..."
        python3 -m venv venv
    fi
    
    # Activate virtual environment
    source venv/bin/activate
    
    # Install dependencies
    print_status "Installing AI backend dependencies..."
    pip install -r requirements.txt
    
    cd ..
    print_success "AI backend setup completed"
}

# Setup Go backend
setup_go_backend() {
    print_status "Setting up Go backend..."
    
    cd backend
    
    # Check if Go is installed
    if ! command -v go &> /dev/null; then
        print_warning "Go is not installed. Skipping local setup. Will use Docker instead."
        cd ..
        return
    fi
    
    # Download dependencies
    print_status "Downloading Go dependencies..."
    go mod tidy
    
    cd ..
    print_success "Go backend setup completed"
}

# Build and start with Docker
start_with_docker() {
    print_status "Starting services with Docker Compose..."
    
    # Build images
    print_status "Building Docker images..."
    docker-compose build
    
    # Start services
    print_status "Starting services..."
    docker-compose up -d
    
    print_success "All services started successfully!"
    
    # Wait for services to be ready
    print_status "Waiting for services to be ready..."
    sleep 10
    
    # Check service health
    check_service_health
}

# Check service health
check_service_health() {
    print_status "Checking service health..."
    
    local services=(
        "http://localhost:3000/health"
        "http://localhost:8000/health"
        "http://localhost:8080/health"
    )
    
    for service in "${services[@]}"; do
        if curl -f -s "$service" > /dev/null; then
            print_success "$service is healthy"
        else
            print_warning "$service is not responding"
        fi
    done
}

# Start services locally (without Docker)
start_locally() {
    print_status "Starting services locally..."
    
    # Start Redis
    if ! command -v redis-server &> /dev/null; then
        print_warning "Redis is not installed. Please install Redis or use Docker."
        return
    fi
    
    print_status "Starting Redis..."
    redis-server --daemonize yes
    
    # Start AI backend
    print_status "Starting AI backend..."
    cd ai-backend
    source venv/bin/activate
    python main.py &
    AI_PID=$!
    cd ..
    
    # Start Go backend
    print_status "Starting Go backend..."
    cd backend
    go run main.go &
    GO_PID=$!
    cd ..
    
    # Start frontend
    print_status "Starting frontend..."
    cd frontend
    npm start &
    FRONTEND_PID=$!
    cd ..
    
    print_success "All services started locally!"
    print_status "Press Ctrl+C to stop all services"
    
    # Wait for interrupt
    trap "kill $AI_PID $GO_PID $FRONTEND_PID; redis-cli shutdown; exit" INT
    wait
}

# Main setup function
main() {
    print_status "Starting Video KYC System setup..."
    
    # Check prerequisites
    check_docker
    check_ports
    
    # Setup components
    setup_frontend
    setup_ai_backend
    setup_go_backend
    
    # Ask user preference
    echo
    print_status "Choose how to run the system:"
    echo "1) Docker Compose (recommended)"
    echo "2) Local development"
    echo "3) Exit"
    echo
    read -p "Enter your choice (1-3): " choice
    
    case $choice in
        1)
            start_with_docker
            ;;
        2)
            start_locally
            ;;
        3)
            print_status "Setup cancelled"
            exit 0
            ;;
        *)
            print_error "Invalid choice. Exiting."
            exit 1
            ;;
    esac
}

# Show usage information
show_usage() {
    echo "Video KYC System Setup Script"
    echo
    echo "Usage: $0 [OPTIONS]"
    echo
    echo "Options:"
    echo "  -h, --help     Show this help message"
    echo "  -d, --docker   Start with Docker Compose"
    echo "  -l, --local    Start locally"
    echo
    echo "Examples:"
    echo "  $0              # Interactive setup"
    echo "  $0 --docker     # Start with Docker"
    echo "  $0 --local      # Start locally"
}

# Parse command line arguments
case "${1:-}" in
    -h|--help)
        show_usage
        exit 0
        ;;
    -d|--docker)
        check_docker
        check_ports
        start_with_docker
        exit 0
        ;;
    -l|--local)
        check_ports
        setup_frontend
        setup_ai_backend
        setup_go_backend
        start_locally
        exit 0
        ;;
    "")
        main
        ;;
    *)
        print_error "Unknown option: $1"
        show_usage
        exit 1
        ;;
esac
