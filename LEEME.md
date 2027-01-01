# Añil: finanzas personales

App web con registro por correo y contraseña o con Google. Cada persona ve solo sus datos.
Hecha con React, TypeScript, Vite y Supabase (acceso y base de datos PostgreSQL).

## Ponerla en línea

### 1. Supabase (ya está hecho)
El proyecto `anil` ya existe en tu organización Personales, con las tablas y la seguridad instaladas.
La URL y la clave publicable ya están en `.env.production`. No vuelvas a ejecutar los archivos de `supabase/`; ya están aplicados y quedan como referencia.
La clave `secret` o `service_role` nunca va en esta app.

### 2. GitHub y Vercel
1. Sube esta carpeta a un repositorio.
2. En Vercel importa el repositorio y publica. No hace falta agregar variables.
3. Copia la dirección que te da Vercel.
4. En Supabase, **Authentication > URL Configuration**, pon esa dirección en **Site URL** y agrégala en **Redirect URLs** terminada en `/`, por ejemplo `https://mi-app.vercel.app/`.

### 3. Entrar con Google
1. En Google Cloud Console crea un proyecto y abre **Google Auth Platform > Clients**.
2. Crea un cliente OAuth de tipo **Web application**.
3. En **Authorized JavaScript origins** pon la dirección de Vercel, sin `/` al final.
4. En **Authorized redirect URIs** pon la dirección de callback que muestra Supabase en **Authentication > Providers > Google**.
5. Copia el Client ID y el Client Secret en esa misma página de Supabase, activa Google y guarda.

## Lo que conviene saber
- **Correos de confirmación.** El servicio de correo incluido en Supabase solo entrega a miembros de tu proyecto y con un límite muy bajo por hora. Sirve si la usas tú. Si otras personas se van a registrar con correo, configura un SMTP propio en Supabase. El acceso con Google no depende de esto.
- **Plan gratis de Supabase.** Un proyecto casi sin uso durante 7 días puede quedar en pausa; se reactiva desde su panel. El plan gratis tampoco ofrece descargar copias: usa **Ajustes > Respaldo completo**.
- **Descuentos de ley.** ISSS, AFP y renta usan las tablas mensuales de 2026. Si cambian, se actualizan en `src/lib/money.ts` (constante `LAW`). En cada pago puedes escribir los montos exactos de tu boleta.
- **En el teléfono.** Abre la app en el navegador y elige **Agregar a pantalla de inicio**.

## Trabajar en tu computadora
```
npm install
cp .env.example .env
npm run dev
npm test                  # cálculos y seguridad de la base de datos
```
Para probar el acceso en local agrega `http://localhost:5173/` a las Redirect URLs de Supabase.
