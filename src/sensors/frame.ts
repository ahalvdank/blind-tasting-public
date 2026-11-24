export interface Vec3 { x: number; y: number; z: number }
export type InputSource = 'sensor' | 'manual' | 'replay';

/** up is acceleration including gravity minus user acceleration, approximately +9.81 on +y when upright.
 * accel is user acceleration with gravity removed, in m/s². Device axes: x right, y up, z toward the user. */
export interface SensorFrame { t: number; up: Vec3; accel: Vec3; source: InputSource }
