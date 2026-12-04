/**
 * Wayfinding text (Phase 11C): district names and purposes, what each piece of infrastructure does
 * (one short, beginner-friendly line), and the destinations the player can be guided to.
 * Vendor-neutral (CLAUDE.md content rules). Positions are floor meters [x, z] (see navigation/campusNav.js).
 */

/** Districts: name, one-line purpose, pictogram (ui/icons.js). */
export const ZONES = {
  hub: { name: 'Central Hub', purpose: 'The campus center. Paths lead to every zone.', icon: 'hub' },
  compute: { name: 'Compute Zone', purpose: 'Servers that run the website and store its data.', icon: 'compute' },
  security: { name: 'Security Zone', purpose: 'A firewall filters traffic to the protected app.', icon: 'security' },
  identity: { name: 'Identity Zone', purpose: 'Vault doors that check who may enter.', icon: 'identity' },
  gateway: { name: 'Internet Gateway', purpose: 'Where traffic from the internet enters the campus.', icon: 'gateway' },
  harborwalk: { name: 'Harborwalk', purpose: 'Waterfront walk and the Overlook pier.', icon: 'wave' } // a place, not a cloud zone
}

/**
 * What each kind of thing is for: the short "function" line shown on its sign and in the action bar.
 * The longer explanation stays behind W (inspect): progressive disclosure.
 */
export const FUNCTIONS = {
  gateway: 'Connects the campus to outside networks',
  loadBalancer: 'Distributes traffic across servers',
  server: 'Processes application requests',
  database: 'Stores and retrieves information',
  replica: 'Keeps an up-to-date copy of the database',
  storage: 'Stores files and other objects',
  firewall: 'Controls permitted network traffic',
  app: 'The service the firewall protects',
  iam: 'Manages identities and access permissions',
  publicSubnet: 'Reachable from the internet',
  privateSubnet: 'No direct internet access',
  vault: 'Opens only for identities with permission',
  badge: 'Checks who may open this door',
  terminal: 'Explains the idea behind what you see here',
  directory: 'Choose a destination and follow the arrows'
}

/**
 * Places the player can be guided to (campus map N, hub directories). `target` = where the
 * arrows lead, `radius` = how close counts as arrived. For a machine or console, every arrival point is
 * within its interaction reach, so "Arrived" always means "you can use it now" (unit tested). `exits` (optional) = the waypoints a route may
 * finish from (the hub: any ring waypoint, so you arrive at the plaza edge nearest to you).
 */
export const DESTINATIONS = [
  { id: 'hub', zone: 'hub', name: 'Central Hub', icon: 'hub', purpose: ZONES.hub.purpose, target: [0, 0], radius: 12.5, exits: ['hubS', 'hubSW', 'hubW', 'hubNW', 'hubN', 'hubNE', 'hubE', 'hubSE'] },
  { id: 'gateway', zone: 'gateway', name: 'Internet Gateway', icon: 'gateway', purpose: FUNCTIONS.gateway, target: [0, 43.2], radius: 1.2 },
  { id: 'harborwalk', zone: 'gateway', name: 'Harborwalk', icon: 'wave', purpose: 'Waterfront walk and the Overlook pier', target: [42, 31.6], radius: 2 }, // Phase 11E
  // District entrances: arrival 1.2 m around a point 1.5 m inside the border, so "Arrived" and "You are here"
  // name the same place (Phase 11G.4).
  { id: 'compute', zone: 'compute', name: 'Compute Zone', icon: 'compute', purpose: ZONES.compute.purpose, target: [-23.5, 0], radius: 1.2 },
  { id: 'loadBalancer', zone: 'compute', name: 'Load Balancer', icon: 'loadBalancer', purpose: FUNCTIONS.loadBalancer, target: [-25, 0], radius: 1 },
  { id: 'webServers', zone: 'compute', name: 'Web Servers', icon: 'server', purpose: FUNCTIONS.server, target: [-36.6, 0.8], radius: 2.4 },
  { id: 'storage', zone: 'compute', name: 'Object Storage', icon: 'storage', purpose: FUNCTIONS.storage, target: [-31.2, -9.8], radius: 0.8 },
  { id: 'database', zone: 'compute', name: 'Database Area', icon: 'database', purpose: `${FUNCTIONS.database} (private subnet)`, target: [-52.4, -4.2], radius: 0.5 },
  { id: 'security', zone: 'security', name: 'Security Zone', icon: 'security', purpose: ZONES.security.purpose, target: [23.5, 0], radius: 1.2 },
  { id: 'firewall', zone: 'security', name: 'Firewall', icon: 'firewall', purpose: FUNCTIONS.firewall, target: [28, 0], radius: 1 },
  { id: 'app', zone: 'security', name: 'Protected App', icon: 'app', purpose: FUNCTIONS.app, target: [41.4, 0], radius: 2.4 },
  { id: 'identity', zone: 'identity', name: 'Identity Zone', icon: 'identity', purpose: ZONES.identity.purpose, target: [0, -23.5], radius: 1.2 },
  { id: 'iam', zone: 'identity', name: 'IAM Terminal', icon: 'iam', purpose: FUNCTIONS.iam, target: [0, -38.7], radius: 0.6 },
  { id: 'vaults', zone: 'identity', name: 'Vault Doors', icon: 'identity', purpose: FUNCTIONS.vault, target: [0, -46.2], radius: 2.8 }
]

/** Guidance lines (action bar, Full assistance). */
export const NAV_TEXT = {
  heading: (name) => `Heading to the ${name}`,
  follow: 'Follow the arrows on the floor. Press N to choose another place.',
  arrived: (name) => `Arrived: ${name}`,
  objective: (name) => `Next step: ${name}`,
  off: 'Navigation help is off. Follow the signs, or turn it on in Settings.',
  choose: 'Choose where to go. The arrows will lead the way.'
}
