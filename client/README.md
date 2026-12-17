# SpareShare3d Client

React 19, TypeScript, and Vite SPA for the .NET 10 SpareShare3d API.

## Setup

```sh
npm install
cp .env.example .env
npm run dev
```

Start the API first; its default development address is `http://localhost:5177`. The client reads this address from `VITE_API_URL` in `.env` and falls back to the same URL. The API's default CORS policy allows the Vite development origins on port 5173.

Authentication uses short-lived bearer tokens stored in `sessionStorage`; users must sign in again after the 30-minute token expires. Password-reset tokens are shown only in Development because no production email provider is configured.

## Checks

```sh
npm run lint
npm run build
```

The model viewer uses Three.js loaders for STL, OBJ, GLTF, and GLB files. GLTF files must embed their buffer and image resources; GLB is recommended for self-contained models. PNG previews are generated in the browser with the same blue material used in the 3D viewer.

Administrators can review and delete submissions and create, edit, or remove categories at `/admin`.
