FROM node:20-alpine AS builder

WORKDIR /app

# Copy local files
COPY . .

# Install and build
RUN npm install
RUN npm run build

# ---------------- Runtime ----------------
FROM node:20-alpine
WORKDIR /app

COPY --from=builder /app /app

RUN mkdir -p /scan
ENV INPUT_FAIL-ON-CRITICAL="true"
ENV INPUT_FAIL-ON-HIGH="false"
ENV INPUT_FAIL-ON-ANY="false"
ENV INPUT_SCAN-LOCKFILES="true"
ENV INPUT_SCAN-NODE-MODULES="false"
ENV INPUT_AGGRESSIVE-MODE="false"
ENV INPUT_OUTPUT-FORMAT="text"
ENV INPUT_WORKING-DIRECTORY="/scan"
# Force CLI — NOT action entrypoint

CMD ["node", "dist/index.js","--path", "/scan"]