/**
 * The interactive cloud components (Phase 6.4): names, types and the inspect text (W).
 * Vendor-neutral and short (CLAUDE.md content rules). Behavior lives in
 * simulation/infrastructure/CloudInfrastructure.js; positions come from the world anchors.
 */
export const INFRASTRUCTURE = {
  gateway: {
    name: 'Internet Gateway',
    type: 'Network gateway',
    zone: 'gateway',
    summary: 'Every request from the internet enters the campus here. If the gateway is down, nothing behind it receives any traffic, however healthy it is.'
  },
  loadBalancer: {
    name: 'Load Balancer',
    type: 'Load balancer',
    zone: 'compute',
    summary: 'Receives requests from the gateway and spreads them across the web servers. Switch it off and the servers sit idle even though they are running.'
  },
  webServers: {
    name: 'Web Servers',
    type: 'Server fleet (32 instances)',
    zone: 'compute',
    summary: 'The application code runs here and answers each request. The servers read and write data in the database and fetch files from object storage.'
  },
  database: {
    name: 'Database',
    type: 'Database (primary + replica)',
    zone: 'compute',
    summary: 'Stores accounts and orders in a private subnet that only the web servers can reach. The replica beside it keeps an up-to-date copy.'
  },
  storage: {
    name: 'Object Storage',
    type: 'Object storage bucket',
    zone: 'compute',
    summary: 'Holds images, uploads and backups as objects. The web servers fetch files from it over HTTP.'
  }
}

/** Short human labels for component states. */
export const STATUS_LABELS = { online: 'Online', offline: 'Offline', failed: 'Failed' }
