# Misiones de Ejercicio (v2.0)

Aplicación móvil (Capacitor Android e iOS) y PWA instalable sin conexión para llevar tus misiones diarias de ejercicio, ganar experiencia (XP), desbloquear medallas, registrar récords personales y pintar tu calendario mensual estilo pintura moderna.

## Novedades v2.0 (20 mejoras basadas en 10 apps líderes)

* **Frecuencia semanal por misión (`L M X J V S D`)**: programa qué días aplica cada ejercicio sin penalizar tus días libres.
* **Días de descanso y Escudos de Racha**: marca días de recuperación o protege tu racha con escudos ganados cada 2 niveles.
* **Dificultad con multiplicador de XP**: Fácil (`×0.75`), Media (`×1`), Difícil (`×1.5`) y Épica (`×2`).
* **Temporizador integrado**: cuenta regresiva, accesos de descanso (`30s`–`10m`) y cronómetro conectado directamente a tus misiones.
* **12 Medallas desbloqueables y Récords Personales (PR)** automáticos por ejercicio.
* **Sensación/energía y notas diarias** guardadas por fecha y visibles desde el calendario.
* **Progreso y analítica**: gráfico de tendencias de los últimos 14 días, equilibrio por categoría, mejor racha histórica y consistencia por misión.
* **3 paletas artísticas** para el *Lienzo Mensual* (*Matisse Gouache*, *Terracota & Océano*, *Botánico & Ocre*) + **Tarjeta resumen PNG compartible**.
* **Feedback táctil y sonoro**: sonidos sintetizados offline (Web Audio API), vibración háptica nativa y confeti artístico.
* **Productividad y respaldo**: búsqueda, reordenamiento, paso rápido personalizable, historial de tandas del día, archivado sin perder historial, recordatorios diarios locales, meta semanal configurable y exportación **JSON** y **CSV**.
* **Cero datos inventados**: inicia completamente en limpio.

## Instalar como PWA (celular o PC)

* **Android (Chrome):** abre la URL de GitHub Pages y toca **Instalar**.
* **iPhone / iPad (Safari):** abre la URL → **Compartir** → **Agregar a inicio**.

## Desarrollo y compilación móvil

```bash
npm install
npm run build:mobile
```

* **Android:** `npm run cap:android` (o descarga el APK desde **Actions → Compilar APK de Android**).
* **iOS (macOS + Xcode):** `npm run cap:ios`.
