# Qubriq – Deployment Guide

## Prerequisites
- .NET 10 SDK
- Node.js 20+ & npm
- MySQL 8.0+

## Configuration (Secrets Never Committed)
Configure connection string and JWT settings via `.NET User Secrets` (Development) or environment variables / secret manager (Production):
- `ConnectionStrings:QubriqDatabase`
- `Jwt:SigningKey` (Base64, >= 32 bytes)
- `Jwt:Issuer`
- `Jwt:Audience`

## Database Setup
```powershell
cd S:\Project_Qubriq\backend\Qubriq.API
dotnet ef database update
```

## Build & Run
1. **Backend:**
   ```powershell
   cd S:\Project_Qubriq\backend\Qubriq.API
   dotnet publish -c Release -o ./publish
   ```
2. **Frontend:**
   ```powershell
   cd S:\Project_Qubriq\frontend
   npm ci
   npm run build
   ```
Serve `frontend/dist` behind a reverse proxy (Nginx/IIS/YARP) forwarding `/api/*` to the ASP.NET Core backend.
