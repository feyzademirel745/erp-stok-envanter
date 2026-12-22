# Arayüz (React + Vite): önce derlenir, sonra nginx ile sunulur
FROM node:20-alpine AS derle
WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY . .
# Arayüz, backend adresini derleme sırasında alır (varsayılan: http://localhost:8000)
ARG VITE_API_URL=http://localhost:8000
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=derle /app/dist /usr/share/nginx/html
EXPOSE 80
