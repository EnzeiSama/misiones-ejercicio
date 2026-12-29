# Misiones de Ejercicio

Aplicación móvil (Capacitor Android e iOS) y PWA instalable sin conexión para llevar tus misiones diarias de ejercicio, ganar experiencia (XP), subir de nivel y pintar tu calendario mensual estilo pintura moderna.

## Características

* **Misiones diarias sin datos de relleno:** comienza en limpio; añades tus ejercicios, la meta al día, unidad y categoría, y registras cuánto lograste con botones rápidos o edición directa.
* **Sistema de XP y niveles:** suma experiencia por avance parcial, misiones completadas (`+80 XP`), esfuerzo extra, día perfecto (`+50 XP`) y racha diaria (`+15 XP/día`), con rangos de *Iniciado* a *Leyenda*.
* **Lienzo Mensual (estilo pintura moderna):** cada día del mes se pinta con composiciones SVG de pinceladas orgánicas (meta 100%, avance parcial o lienzo sin ejercicio).
* **100% local y sin conexión:** tus datos viven en tu dispositivo, con opción para exportar e importar respaldos en JSON, tema claro/oscuro y respuesta háptica nativa en móvil.

## Instalar como PWA (celular o PC)

Una vez publicada en GitHub Pages:
* **Android (Chrome):** abre la URL y toca el botón **Instalar** (o menú `⋮` → *Instalar aplicación*).
* **iPhone / iPad (Safari):** abre la URL, toca **Compartir** → **Agregar a inicio**.

## Compilar app móvil (Android e iOS)

```bash
npm install
npm run build
npx cap sync
```

* **Android:** abre la carpeta `android/` en Android Studio (`npx cap open android`) o descarga el APK generado automáticamente en la pestaña **Actions → Compilar APK de Android** de este repositorio.
* **iOS (requiere macOS y Xcode):** ejecuta `npx cap open ios` para compilar e instalar en iPhone.
