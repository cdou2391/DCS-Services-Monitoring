#!/bin/bash
set -e

detect_distro() {
  if [ -f /etc/os-release ]; then
    . /etc/os-release
    echo "$ID"
  else
    echo "unknown"
  fi
}

DISTRO=$(detect_distro)
echo "==> Detected distro: $DISTRO"

install_debian() {
  sudo apt-get update -y
  sudo apt-get install -y ca-certificates curl gnupg lsb-release

  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/${DISTRO}/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  sudo chmod a+r /etc/apt/keyrings/docker.gpg

  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/${DISTRO} $(lsb_release -cs) stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
}

install_rhel() {
  sudo yum install -y yum-utils
  sudo yum-config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo
  sudo yum install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo systemctl enable --now docker 2>/dev/null || sudo service docker start
}

install_fedora() {
  sudo dnf install -y dnf-plugins-core
  sudo dnf config-manager --add-repo https://download.docker.com/linux/fedora/docker-ce.repo
  sudo dnf install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo systemctl enable --now docker 2>/dev/null || sudo service docker start
}

install_arch() {
  sudo pacman -Sy --noconfirm docker docker-compose
  sudo systemctl enable --now docker 2>/dev/null || sudo service docker start
}

case "$DISTRO" in
  ubuntu|debian|linuxmint|pop)
    echo "==> Using Debian/Ubuntu installer..."
    install_debian
    ;;
  centos|rhel|almalinux|rocky)
    echo "==> Using RHEL/CentOS installer..."
    install_rhel
    ;;
  fedora)
    echo "==> Using Fedora installer..."
    install_fedora
    ;;
  arch|manjaro)
    echo "==> Using Arch installer..."
    install_arch
    ;;
  *)
    echo "Unsupported distro: $DISTRO"
    echo "Please install Docker manually: https://docs.docker.com/engine/install/"
    exit 1
    ;;
esac

echo "==> Adding $USER to docker group..."
sudo usermod -aG docker "$USER"

echo "==> Starting Docker service..."
sudo service docker start 2>/dev/null || sudo systemctl start docker 2>/dev/null || true

echo ""
echo "Docker version:         $(docker --version)"
echo "Docker Compose version: $(docker compose version)"
echo ""
echo "Done! Run 'newgrp docker' or open a new terminal to use Docker without sudo."
