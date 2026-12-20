#!/usr/bin/env bash
set -e

SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
DST_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/SzopoZegar"
OLD_DST_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/ZegarCiastaSzopa"
APP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"

echo "========================================================"
echo "          INSTALATOR: SZOPOZEGAR (TikTok Live)"
echo "========================================================"
echo ""

mkdir -p "$DST_DIR" "$APP_DIR"

for f in config.html layer-border-alerts.html layer-szopozegar.html layer-background.html raccoon-cake-timer.html raccoon.png paw.png cake-body.png cake-plate.png server.py server.ps1 Uruchom_Zegar.sh Uruchom_Zegar.bat Uruchom_Zegar.command instrukcja.html INSTRUKCJA.txt; do
  if [ -f "$SRC_DIR/$f" ]; then
    cp -f "$SRC_DIR/$f" "$DST_DIR/$f"
  fi
done
for sub in css js docs; do
  if [ -d "$SRC_DIR/$sub" ]; then
    cp -rf "$SRC_DIR/$sub" "$DST_DIR/"
  fi
done

# Zachowaj istniejącą konfigurację przy aktualizacji; przenieś config.json ze starego ZegarCiastaSzopa jeśli istnieje
if [ ! -f "$DST_DIR/config.json" ]; then
  if [ -f "$SRC_DIR/config.json" ]; then
    cp "$SRC_DIR/config.json" "$DST_DIR/config.json"
  elif [ -f "$OLD_DST_DIR/config.json" ]; then
    cp "$OLD_DST_DIR/config.json" "$DST_DIR/config.json"
  fi
fi

chmod +x "$DST_DIR/Uruchom_Zegar.sh" "$DST_DIR/server.py" "$DST_DIR/Uruchom_Zegar.command" 2>/dev/null || true

DESKTOP_ENTRY="[Desktop Entry]
Type=Application
Name=SzopoZegar
Comment=Nakładka zegara TikTok Live z radiem AI
Exec=\"$DST_DIR/Uruchom_Zegar.sh\"
Path=$DST_DIR
Icon=$DST_DIR/raccoon.png
Terminal=true
Categories=AudioVideo;Utility;
"

rm -f "$APP_DIR/zegar-ciasta-szopa.desktop"
printf "%s" "$DESKTOP_ENTRY" > "$APP_DIR/szopozegar.desktop"
chmod +x "$APP_DIR/szopozegar.desktop"

for DESK in "$HOME/Pulpit" "$HOME/Desktop"; do
  if [ -d "$DESK" ]; then
    rm -f "$DESK/ZegarCiastaSzopa.desktop"
    printf "%s" "$DESKTOP_ENTRY" > "$DESK/SzopoZegar.desktop"
    chmod +x "$DESK/SzopoZegar.desktop"
  fi
done

cat > "$DST_DIR/Odinstaluj.sh" <<'EOF'
#!/usr/bin/env bash
rm -f "${XDG_DATA_HOME:-$HOME/.local/share}/applications/szopozegar.desktop"
rm -f "$HOME/Pulpit/SzopoZegar.desktop" "$HOME/Desktop/SzopoZegar.desktop"
echo "Usunięto skróty. Aby usunąć wszystkie pliki i konfigurację, usuń folder:"
echo "  ${XDG_DATA_HOME:-$HOME/.local/share}/SzopoZegar"
EOF
chmod +x "$DST_DIR/Odinstaluj.sh"

echo "Zainstalowano pomyślnie w: $DST_DIR"
echo "Dodano ikonę 'SzopoZegar' w menu aplikacji (oraz na Pulpicie, jeśli istnieje)."
echo ""
read -r -p "Czy uruchomić SzopoZegar teraz? (t/n): " ans
case "$ans" in
  t|T|y|Y)
    exec "$DST_DIR/Uruchom_Zegar.sh"
    ;;
esac
