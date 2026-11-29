#!/bin/bash

# Script para configurar entorno virtual, instalar dependencias y ejecutar actualizar_precios.py

set -e  # Detener en caso de error

echo "=================================================="
echo "  Configuración de Servicio de Actualización"
echo "  de Precios desde Cola"
echo "=================================================="
echo ""

# Directorio del script
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

echo "📂 Directorio de trabajo: $SCRIPT_DIR"
echo ""

# Verificar que Python3 esté instalado
if ! command -v python3 &> /dev/null; then
    echo "❌ Error: python3 no está instalado"
    echo "   Instálalo con: sudo apt install python3 python3-venv python3-pip"
    exit 1
fi

PYTHON_VERSION=$(python3 --version)
echo "✓ Python encontrado: $PYTHON_VERSION"
echo ""

# Entorno virtual local: se usa siempre y se recrea si falta o está roto
# (por ejemplo, si el proyecto se movió de carpeta y activate apunta a la ruta vieja)
VENV_DIR="$SCRIPT_DIR/venv"
VENV_PY="$VENV_DIR/bin/python"

venv_valido() {
    [ -x "$VENV_PY" ] &&
    grep -qF "$VENV_DIR" "$VENV_DIR/bin/activate" 2>/dev/null &&
    "$VENV_PY" -c 'import sys; sys.exit(sys.prefix == sys.base_prefix)' 2>/dev/null &&
    "$VENV_PY" -m pip --version &> /dev/null
}

if venv_valido; then
    echo "✓ Entorno virtual ya existe"
else
    echo "📦 Entorno virtual inexistente o inválido, creándolo..."
    rm -rf "$VENV_DIR"
    if ! python3 -m venv "$VENV_DIR" || ! venv_valido; then
        echo "❌ Error: no se pudo crear el entorno virtual en $VENV_DIR"
        echo "   Instala el soporte con: sudo apt install python3-venv"
        exit 1
    fi
    echo "✓ Entorno virtual creado"
fi
echo ""

# Desactivar instalación en user site para evitar conflictos
export PIP_USER=false

# Actualizar pip
echo "⬆️  Actualizando pip..."
"$VENV_PY" -m pip install --upgrade pip --quiet
echo "✓ pip actualizado"
echo ""

# Instalar dependencias
echo "📥 Instalando dependencias..."

# Lista de paquetes necesarios
PACKAGES=(
    "requests"
    "python-dotenv"
    "mysql-connector-python"
    "python-dateutil"
)

for package in "${PACKAGES[@]}"; do
    echo "  - Instalando $package..."
    "$VENV_PY" -m pip install "$package" --quiet
done

echo "✓ Todas las dependencias instaladas"
echo ""

# Verificar que el archivo .env existe
ENV_FILE="../back/.env"
if [ ! -f "$ENV_FILE" ]; then
    echo "⚠️  Advertencia: No se encontró el archivo $ENV_FILE"
    echo "   Asegúrate de configurar las variables de entorno de la base de datos"
    echo ""
fi

# Verificar que actualizar_precios.py existe
if [ ! -f "actualizar_precios.py" ]; then
    echo "❌ Error: No se encontró actualizar_precios.py"
    exit 1
fi

echo "=================================================="
echo "  Configuración completada exitosamente"
echo "=================================================="
echo ""
echo "🚀 Iniciando procesador de productos..."
echo ""
echo "=================================================="
echo ""

# Ejecutar el script Python con el intérprete del entorno virtual
"$VENV_PY" actualizar_precios.py
