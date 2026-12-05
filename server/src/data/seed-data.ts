import { BusDef, RouteDef, Role } from '../types';

/**
 * Demonstration data for Kakinada, Andhra Pradesh.
 * Stop coordinates are approximate and for simulation only.
 */
export const SEED_ROUTES: RouteDef[] = [
  {
    id: 'route-r1',
    code: 'R1',
    name: 'Bhanugudi Junction ➔ JNTUK North Campus',
    color: '#2563eb',
    stops: [
      { id: 'r1-s1', name: 'Bhanugudi Junction', lat: 16.9490, lng: 82.2395 },
      { id: 'r1-s2', name: 'Suryaraopeta', lat: 16.9535, lng: 82.2412 },
      { id: 'r1-s3', name: 'Kakinada Bus Complex', lat: 16.9605, lng: 82.2376 },
      { id: 'r1-s4', name: 'Jagannaickpur', lat: 16.9682, lng: 82.2396 },
      { id: 'r1-s5', name: 'Ramanayyapeta', lat: 16.9742, lng: 82.2431 },
      { id: 'r1-s6', name: 'JNTUK North Campus', lat: 16.9796, lng: 82.2446 },
    ],
  },
  {
    id: 'route-r2',
    code: 'R2',
    name: 'JNTUK North Campus ➔ Bhanugudi Junction',
    color: '#db2777',
    stops: [
      { id: 'r2-s1', name: 'JNTUK North Campus', lat: 16.9796, lng: 82.2446 },
      { id: 'r2-s2', name: 'Ramanayyapeta', lat: 16.9742, lng: 82.2431 },
      { id: 'r2-s3', name: 'Jagannaickpur', lat: 16.9682, lng: 82.2396 },
      { id: 'r2-s4', name: 'Kakinada Bus Complex', lat: 16.9605, lng: 82.2376 },
      { id: 'r2-s5', name: 'Suryaraopeta', lat: 16.9535, lng: 82.2412 },
      { id: 'r2-s6', name: 'Bhanugudi Junction', lat: 16.9490, lng: 82.2395 },
    ],
  },
  {
    id: 'route-r3',
    code: 'R3',
    name: 'Kakinada Port ➔ JNTUK North Campus',
    color: '#059669',
    stops: [
      { id: 'r3-s1', name: 'Kakinada Port Gate', lat: 16.9560, lng: 82.2562 },
      { id: 'r3-s2', name: 'Main Road Junction', lat: 16.9610, lng: 82.2482 },
      { id: 'r3-s3', name: 'Kakinada Bus Complex', lat: 16.9605, lng: 82.2376 },
      { id: 'r3-s4', name: 'Jagannaickpur', lat: 16.9682, lng: 82.2396 },
      { id: 'r3-s5', name: 'JNTUK North Campus', lat: 16.9796, lng: 82.2446 },
    ],
  },
  // ---- Surampalem campuses (ADB Road). Coordinates are approximate: edit here if a stop sits in the wrong place. ----
  {
    id: 'route-r4',
    code: 'R4',
    name: 'Kakinada Bus Complex ➔ Aditya University',
    color: '#ea580c',
    stops: [
      { id: 'r4-s1', name: 'Kakinada Bus Complex', lat: 16.9605, lng: 82.2376 },
      { id: 'r4-s2', name: 'Sarpavaram Junction', lat: 16.9895, lng: 82.2105 },
      { id: 'r4-s3', name: 'Samalkot', lat: 17.0518, lng: 82.1700 },
      { id: 'r4-s4', name: 'Peddapuram', lat: 17.0777, lng: 82.1360 },
      { id: 'r4-s5', name: 'Aditya University', lat: 17.0905, lng: 82.0660 },
    ],
  },
  {
    id: 'route-r5',
    code: 'R5',
    name: 'Bhanugudi Junction ➔ Pragati Engineering College (via Aditya)',
    color: '#7c3aed',
    stops: [
      { id: 'r5-s1', name: 'Bhanugudi Junction', lat: 16.9490, lng: 82.2395 },
      { id: 'r5-s2', name: 'Kakinada Bus Complex', lat: 16.9605, lng: 82.2376 },
      { id: 'r5-s3', name: 'Sarpavaram Junction', lat: 16.9895, lng: 82.2105 },
      { id: 'r5-s4', name: 'Samalkot', lat: 17.0518, lng: 82.1700 },
      { id: 'r5-s5', name: 'Peddapuram', lat: 17.0777, lng: 82.1360 },
      { id: 'r5-s6', name: 'Aditya University', lat: 17.0905, lng: 82.0660 },
      { id: 'r5-s7', name: 'Pragati Engineering College', lat: 17.0925, lng: 82.0610 },
    ],
  },
  {
    id: 'route-r6',
    code: 'R6',
    name: 'Aditya University ➔ Kakinada Bus Complex',
    color: '#0891b2',
    stops: [
      { id: 'r6-s1', name: 'Aditya University', lat: 17.0905, lng: 82.0660 },
      { id: 'r6-s2', name: 'Peddapuram', lat: 17.0777, lng: 82.1360 },
      { id: 'r6-s3', name: 'Samalkot', lat: 17.0518, lng: 82.1700 },
      { id: 'r6-s4', name: 'Sarpavaram Junction', lat: 16.9895, lng: 82.2105 },
      { id: 'r6-s5', name: 'Kakinada Bus Complex', lat: 16.9605, lng: 82.2376 },
    ],
  },
  {
    id: 'route-r7',
    code: 'R7',
    name: 'Pragati Engineering College ➔ JNTUK North Campus',
    color: '#be123c',
    stops: [
      { id: 'r7-s1', name: 'Pragati Engineering College', lat: 17.0925, lng: 82.0610 },
      { id: 'r7-s2', name: 'Aditya University', lat: 17.0905, lng: 82.0660 },
      { id: 'r7-s3', name: 'Peddapuram', lat: 17.0777, lng: 82.1360 },
      { id: 'r7-s4', name: 'Samalkot', lat: 17.0518, lng: 82.1700 },
      { id: 'r7-s5', name: 'Sarpavaram Junction', lat: 16.9895, lng: 82.2105 },
      { id: 'r7-s6', name: 'Kakinada Bus Complex', lat: 16.9605, lng: 82.2376 },
      { id: 'r7-s7', name: 'JNTUK North Campus', lat: 16.9796, lng: 82.2446 },
    ],
  },
];

export const SEED_BUSES: BusDef[] = [
  { id: 'bus-1011', plate: 'AP-05-TX-1011', routeId: 'route-r1', hasAC: true, seatCapacity: 40, standingCapacity: 30, baseSpeedKmh: 24, occupancyBias: 4 },
  { id: 'bus-1012', plate: 'AP-05-TX-1012', routeId: 'route-r1', hasAC: false, seatCapacity: 44, standingCapacity: 34, baseSpeedKmh: 22, occupancyBias: -6 },
  { id: 'bus-1013', plate: 'AP-05-TX-1013', routeId: 'route-r1', hasAC: false, seatCapacity: 44, standingCapacity: 34, baseSpeedKmh: 26, occupancyBias: 8 },
  { id: 'bus-2021', plate: 'AP-05-TX-2021', routeId: 'route-r2', hasAC: false, seatCapacity: 44, standingCapacity: 34, baseSpeedKmh: 23, occupancyBias: 2 },
  { id: 'bus-2022', plate: 'AP-05-TX-2022', routeId: 'route-r2', hasAC: true, seatCapacity: 40, standingCapacity: 30, baseSpeedKmh: 25, occupancyBias: -4 },
  { id: 'bus-3031', plate: 'AP-05-TX-3031', routeId: 'route-r3', hasAC: true, seatCapacity: 40, standingCapacity: 30, baseSpeedKmh: 24, occupancyBias: 0 },
  { id: 'bus-3032', plate: 'AP-05-TX-3032', routeId: 'route-r3', hasAC: false, seatCapacity: 44, standingCapacity: 34, baseSpeedKmh: 21, occupancyBias: 6 },
  { id: 'bus-4041', plate: 'AP-05-TX-4041', routeId: 'route-r4', hasAC: true, seatCapacity: 40, standingCapacity: 30, baseSpeedKmh: 32, occupancyBias: 3 },
  { id: 'bus-4042', plate: 'AP-05-TX-4042', routeId: 'route-r4', hasAC: false, seatCapacity: 44, standingCapacity: 34, baseSpeedKmh: 30, occupancyBias: -2 },
  { id: 'bus-5051', plate: 'AP-05-TX-5051', routeId: 'route-r5', hasAC: false, seatCapacity: 44, standingCapacity: 34, baseSpeedKmh: 31, occupancyBias: 5 },
  { id: 'bus-5052', plate: 'AP-05-TX-5052', routeId: 'route-r5', hasAC: true, seatCapacity: 40, standingCapacity: 30, baseSpeedKmh: 33, occupancyBias: -5 },
  { id: 'bus-6061', plate: 'AP-05-TX-6061', routeId: 'route-r6', hasAC: false, seatCapacity: 44, standingCapacity: 34, baseSpeedKmh: 30, occupancyBias: 4 },
  { id: 'bus-6062', plate: 'AP-05-TX-6062', routeId: 'route-r6', hasAC: true, seatCapacity: 40, standingCapacity: 30, baseSpeedKmh: 32, occupancyBias: -3 },
  { id: 'bus-7071', plate: 'AP-05-TX-7071', routeId: 'route-r7', hasAC: false, seatCapacity: 44, standingCapacity: 34, baseSpeedKmh: 31, occupancyBias: 6 },
  { id: 'bus-7072', plate: 'AP-05-TX-7072', routeId: 'route-r7', hasAC: true, seatCapacity: 40, standingCapacity: 30, baseSpeedKmh: 33, occupancyBias: 0 },
];

export const DEMO_PASSWORD = 'Transit@123';

export interface SeedUser {
  email: string;
  name: string;
  role: Role;
  assignedBusPlate?: string;
}

/** Only a student demo account is seeded. The single admin (the owner) is created from ADMIN_EMAIL / ADMIN_PASSWORD. */
export const SEED_USERS: SeedUser[] = [
  { email: 'student@jntuk.edu.in', name: 'Demo Student', role: 'STUDENT' },
];

/** Old public demo staff accounts. If they still carry the public demo password they are disabled at startup. */
export const RETIRED_DEMO_EMAILS = [
  'driver@aprtc-demo.in',
  'conductor@aprtc-demo.in',
  'authority@aptransit.gov.in',
  'admin@aptransit.gov.in',
];
