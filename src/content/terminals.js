/**
 * Info terminal content (GAME_DESIGN §7). One entry per terminal placed in the world
 * (world/zones/*.js `kit.terminal({ id })`; a unit test checks they match one to one).
 *
 * Rules (CLAUDE.md, educational content): vendor-neutral generic terms, factually correct,
 * 2–4 sentences per explanation, tied to what the player can see around the terminal.
 *
 * Fields:
 *  - title    shown on the panel and in the HUD prompt
 *  - summary  one sentence for the inspect card (W)
 *  - body     the explanation (2–4 sentences)
 *  - seeIt    "see it in the world": what to look at nearby
 *  - terms    glossary terms unlocked by reading this terminal
 */
export const TERMINALS = {
  'hub-welcome': {
    title: 'Welcome to the Cloud Campus',
    summary: 'How this campus maps to a real cloud application.',
    body: 'This campus is a cloud application you can walk through. Requests from users enter at the Internet Gateway and are spread across the servers of the Compute Zone. The Security Zone shows how a firewall filters traffic, and the Identity Zone how permissions decide who may do what. Every terminal explains one of these ideas.',
    seeIt: 'Follow the glowing floor paths: each color leads to a different zone.',
    terms: [
      { term: 'Internet gateway', definition: 'The connection point between a cloud network and the internet: traffic to and from the outside passes through it.' },
      { term: 'Network traffic', definition: 'The data moving between computers over a network, sent in small units called packets.' }
    ]
  },
  'hub-cloud': {
    title: 'What is "the cloud"?',
    summary: 'Computing resources rented over the internet, on demand.',
    body: '"The cloud" means computing resources (servers, storage, databases, networks) that you rent over the internet from a provider\'s data centers instead of buying the hardware. You request them on demand, scale them up or down in minutes, and pay for what you use. The hardware still exists; someone else runs it.',
    seeIt: 'The floating cloud above the Beacon: everything on this campus is a rented resource.',
    terms: [
      { term: 'Cloud computing', definition: 'On-demand access to computing resources over the internet, paid for as you use them.' },
      { term: 'Elasticity', definition: 'The ability to add or remove resources quickly as demand rises and falls.' }
    ]
  },
  'hub-shared': {
    title: 'Shared responsibility',
    summary: 'The provider secures the cloud; you secure what you put in it.',
    body: 'Security in the cloud is shared. The provider protects the data centers, the hardware and the core infrastructure; the customer protects what they build on it: their data, user accounts, permissions and network rules. Many real cloud breaches come from customer-side mistakes, such as storage accidentally left open to the public.',
    seeIt: 'The Security Zone (east) and the Identity Zone (north) are your side of the deal.',
    terms: [
      { term: 'Shared responsibility model', definition: 'The split of security duties between the cloud provider (the infrastructure) and the customer (data, access and configuration).' }
    ]
  },
  'hub-zones': {
    title: 'Campus map',
    summary: 'Four areas, one request path.',
    body: 'South: the Internet Gateway (amber), where outside traffic enters. West: the Compute Zone (cyan), with the load balancer, web servers, database and storage. East: the Security Zone (red), where the firewall filters traffic. North: the Identity Zone (purple), which decides who may do what.',
    seeIt: 'The signposts around the hub point to each zone in its color.',
    terms: []
  },

  'compute-lb': {
    title: 'Load balancers',
    summary: 'One front door that spreads requests across many servers.',
    body: 'A load balancer is the single entry point for a group of identical servers. It spreads incoming requests across them, regularly checks their health, and stops sending traffic to any server that fails. Users see one address, while servers behind it can be added, removed or replaced without downtime.',
    seeIt: 'The tall cyan tower: cables run from it to the server racks.',
    terms: [
      { term: 'Load balancer', definition: 'A service that distributes incoming requests across several servers.' },
      { term: 'Health check', definition: 'A regular test request used to decide whether a server should receive traffic.' }
    ]
  },
  'compute-servers': {
    title: 'Web servers & scaling',
    summary: 'Many identical servers instead of one big machine.',
    body: 'Web servers run the application code that answers each request. Cloud applications usually run many identical servers: scaling out adds more of them when traffic grows and removes them when it drops. Because any server can answer any request, losing one does not take the application down.',
    seeIt: 'The four rows of server racks; their lights show the servers at work.',
    terms: [
      { term: 'Web server', definition: 'A server that runs the application code and answers requests from users\' browsers.' },
      { term: 'Redundancy', definition: 'Keeping extra copies of servers or data, so another can take over when one fails.' },
      { term: 'High availability', definition: 'Designing a system to keep working when one of its parts fails, usually through redundancy.' },
      { term: 'Horizontal scaling', definition: 'Adding more machines of the same kind to share the load ("scaling out").' },
      { term: 'Vertical scaling', definition: 'Making one machine bigger, with more CPU or memory ("scaling up").' }
    ]
  },
  'compute-db': {
    title: 'Databases & private subnets',
    summary: 'Important data, kept where the internet cannot reach it.',
    body: 'Databases store the application\'s important data, such as accounts and orders. They sit in a private subnet: a part of the network with no direct route from the internet, so only the application\'s own servers can reach them. A replica keeps an up-to-date copy of the data, ready to take over if the primary database fails.',
    seeIt: 'The two silos behind the fence: the primary database and its replica.',
    terms: [
      { term: 'Database', definition: 'An organized store of an application\'s data, such as accounts and orders, that programs can search and update.' },
      { term: 'Private subnet', definition: 'A part of a network that the internet cannot reach directly; only systems inside the network can connect to it.' },
      { term: 'Public subnet', definition: 'A part of a network with a route to the internet, for things that must be reachable, such as a load balancer.' },
      { term: 'Replica', definition: 'A copy of a database kept in sync with the primary, used for failover or extra reads.' }
    ]
  },
  'compute-storage': {
    title: 'Object storage',
    summary: 'Files stored as objects in buckets, fetched over the web.',
    body: 'Object storage keeps files such as images, videos, backups and logs as objects inside containers often called buckets. Each object has its data, some metadata and a unique key, and is fetched over HTTP instead of from a disk attached to a server. It grows almost without limit and keeps copies on several devices, but a bucket accidentally made public is a classic cloud mistake.',
    seeIt: 'The stacked crates nearby: try jumping onto them.',
    terms: [
      { term: 'Object storage', definition: 'Storage that keeps files as objects (data, metadata and a key), accessed over HTTP.' },
      { term: 'Bucket', definition: 'A named container for objects in object storage, with its own access settings.' }
    ]
  },

  'security-firewall': {
    title: 'Firewalls',
    summary: 'Decides which network traffic may pass.',
    body: 'A firewall decides which network traffic may pass, using a list of rules. In the cloud, firewalls are software settings attached to servers and subnets, and they drop any traffic that no rule allows. You set this campus\'s rules in the Security Console: press S.',
    seeIt: 'The red energy gate in the wall: every packet entering the perimeter crosses it.',
    terms: [
      { term: 'Firewall', definition: 'A filter that allows or blocks network traffic according to rules.' }
    ]
  },
  'security-rules': {
    title: 'How firewall rules work',
    summary: 'Checked top to bottom; the first match decides.',
    body: 'In many firewalls, including the one on this campus, rules are checked from top to bottom and the first rule that matches decides whether a packet is allowed or denied. A rule matches on things like the source address, the protocol and the destination port, such as port 443 for HTTPS. A good rule list ends with "deny everything else", so anything you did not plan for is blocked.',
    seeIt: 'At the gate, allowed packets pass and blocked ones shatter: each was decided by the first rule that matched.',
    terms: [
      { term: 'Port', definition: 'A number that identifies which service on a machine a connection is for (443 = HTTPS).' },
      { term: 'Implicit deny (default deny)', definition: 'Blocking everything that no rule or policy explicitly allows.' }
    ]
  },
  'security-threats': {
    title: 'Common attacks',
    summary: 'What the perimeter is defending against.',
    body: 'A DDoS (distributed denial-of-service) attack floods a service with traffic from many machines to knock it offline. Port scanning probes a system for open ports to find something to attack. Brute-force attacks try password after password until one works, which is why rate limits and strong authentication matter.',
    seeIt: 'The watch towers stand for monitoring. A firewall does not keep what it blocks: it simply drops it.',
    terms: [
      { term: 'DDoS', definition: 'Distributed denial of service: overwhelming a service with traffic from many sources.' },
      { term: 'Port scan', definition: 'Probing a system to find which ports are open.' },
      { term: 'Brute-force attack', definition: 'Guessing passwords or keys by trying many combinations.' }
    ]
  },
  'security-defense': {
    title: 'Defense in depth',
    summary: 'Several independent layers, so one failure is not fatal.',
    body: 'Defense in depth means stacking independent layers of protection: firewalls, private subnets, access control, encryption and monitoring. An attacker who gets past one layer still faces the next. No single control is perfect, so a secure system never relies on just one.',
    seeIt: 'Gate, wall, towers and the protected application behind them: count the layers.',
    terms: [
      { term: 'Defense in depth', definition: 'Using several independent security layers so one failure does not expose everything.' },
      { term: 'Encryption', definition: 'Scrambling data so only someone with the right key can read it.' }
    ]
  },

  'identity-iam': {
    title: 'Identity & access management',
    summary: 'Who can do what to which resource.',
    body: 'Identity and access management (IAM) controls who can do what to which resource. Every request is checked against policies: an explicit deny always wins, otherwise the request needs an explicit allow, and anything not allowed is denied by default. You attach and test this campus\'s policies in the Security Console\'s Identity tab: press S.',
    seeIt: 'The three vault doors: each one opens only for requests that the policies allow.',
    terms: [
      { term: 'IAM', definition: 'Identity and access management: the system that decides who may do what to which resource.' },
      { term: 'Policy', definition: 'A document listing actions that are allowed or denied on resources.' },
      { term: 'Explicit deny', definition: 'A policy statement that forbids an action; it always overrides any allow.' }
    ]
  },
  'identity-users': {
    title: 'Users, roles and policies',
    summary: 'Identities, the permissions they take on, and the rules behind them.',
    body: 'Users are the people or applications that sign in. Roles are sets of permissions that a user or a service takes on for a specific job, often only temporarily. Policies list the allowed and denied actions; they are attached to users, groups or roles, and every request is checked against them.',
    seeIt: 'The badge readers beside each vault door check who is asking.',
    terms: [
      { term: 'Role', definition: 'A set of permissions that users or services can take on to do a job.' }
    ]
  },
  'identity-least': {
    title: 'Least privilege',
    summary: 'Only the permissions a job needs, nothing more.',
    body: 'The principle of least privilege means giving each user or service only the permissions it needs for its job. If an account is ever stolen, the damage is limited to what that account was allowed to do. Permissions that are no longer used should be reviewed and removed.',
    seeIt: 'Three doors, three levels of access: not everyone needs a key to all of them.',
    terms: [
      { term: 'Least privilege', definition: 'Granting only the minimum permissions needed for a task.' },
      { term: 'Blast radius', definition: 'How much damage one failure or one stolen account can cause; least privilege keeps it small.' }
    ]
  },
  'identity-mfa': {
    title: 'Authentication & MFA',
    summary: 'Proving who you are, with more than a password.',
    body: 'Authentication proves who you are; authorization then decides what you may do. Multi-factor authentication (MFA) asks for two or more kinds of proof: something you know (a password), something you have (a phone or a security key) or something you are (a fingerprint). With MFA, a stolen password alone is not enough to get in.',
    seeIt: 'The badge readers are the "something you have" factor of this vault.',
    terms: [
      { term: 'Authentication', definition: 'Proving who you are.' },
      { term: 'Authorization', definition: 'Deciding what an authenticated identity is allowed to do.' },
      { term: 'MFA', definition: 'Multi-factor authentication: signing in with two or more independent kinds of proof.' }
    ]
  }
}

/** Number of terminals (the HUD discovery counter's total). */
export const TERMINAL_COUNT = Object.keys(TERMINALS).length
