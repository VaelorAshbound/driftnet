### 2026-12-12T12:45:58Z
Created.

### 2026-12-13T10:40:59Z
phase: backlog -> build

### 2026-12-13T10:40:59Z
Started on branch feat/dn-7-device-page. Design: route src/routes/dev/device.tsx throws notFound() unless import.meta.env.DEV (page code tree-shaken from prod; a test greps dist; a11y SCREENS expects 404 at /dev/device). Measurements via JS-built probe element (CSSOM is allowed under the strict CSP, style attributes are not). Pure logic device-metrics.ts + DeviceReport component unit-tested; route = thin wiring (coverage-excluded like all routes). Owner opens it from vp dev --host over Wi-Fi; standalone (installed) values come with DN-10 (needs https + manifest).
