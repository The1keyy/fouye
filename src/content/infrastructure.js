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
  web1: {
    name: 'Web Server 1',
    type: 'Web server · rack row of 8 machines',
    zone: 'compute',
    summary: 'One of four identical servers behind the load balancer. Switch it off and the load balancer sends its share of requests to the others, which become busier; with too few servers left, some requests are dropped.'
  },
  web2: {
    name: 'Web Server 2',
    type: 'Web server · rack row of 8 machines',
    zone: 'compute',
    summary: 'One of four identical servers behind the load balancer. Switch it off and the load balancer sends its share of requests to the others, which become busier; with too few servers left, some requests are dropped.'
  },
  web3: {
    name: 'Web Server 3',
    type: 'Web server · rack row of 8 machines',
    zone: 'compute',
    summary: 'One of four identical servers behind the load balancer. Switch it off and the load balancer sends its share of requests to the others, which become busier; with too few servers left, some requests are dropped.'
  },
  web4: {
    name: 'Web Server 4',
    type: 'Web server · rack row of 8 machines',
    zone: 'compute',
    summary: 'One of four identical servers behind the load balancer. Switch it off and the load balancer sends its share of requests to the others, which become busier; with too few servers left, some requests are dropped.'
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

/** Name used when "all four web servers" is the reason something is idle. */
export const GROUP_NAMES = { webServers: 'Web Servers' }

/**
 * Network view legend note: what the simulation simplifies (11G.5). The number matches
 * config.network.traffic.requestsPerPacket.
 */
export const NETWORK_NOTE = 'Simplified: each packet stands for about 150 requests, and the replica only copies the database (here it does not take over).'

/** Short human labels for component states. */
export const STATUS_LABELS = { online: 'Online', offline: 'Offline', failed: 'Failed' }
