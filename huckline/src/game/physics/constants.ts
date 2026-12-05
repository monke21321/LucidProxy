// Shared physical constants. Tuned for a responsive but momentum-driven feel.

export const GRAVITY = 9.81;
export const PHYS_DT = 1 / 120;

export const SNOW_FRICTION = 0.035; // kinetic friction coefficient (waxed ski on groomed snow)
export const DRAG_STAND = 0.0052; // quadratic air drag (1/m), upright
export const DRAG_TUCK = 0.0027; // tucked
export const DRAG_AIR = 0.0036; // spread out in the air
export const BRAKE_DECEL = 7.5; // m/s^2 added by a hockey-stop skid

export const CARVE_GRIP = 26; // lateral acceleration capacity while carving (m/s^2)
export const SKID_FRICTION = 0.85; // sideways sliding friction multiplier (* g)
export const STEER_RATE_LOW = 3.4; // rad/s heading change at low speed
export const STEER_RATE_HIGH = 1.55; // rad/s at high speed

export const POP_MIN = 2.2; // m/s pop impulse with an untimed tap
export const POP_MAX = 4.6; // m/s with full charge
export const CHARGE_TIME = 0.55; // seconds to reach full charge

export const SPIN_MAX = 11.8; // rad/s
export const FLIP_MAX = 6.8;
export const ROLL_MAX = 7.2;
export const SPIN_ACCEL = 5.5; // 1/s response toward target rate
export const FLIP_ACCEL = 4.6;
export const ROLL_ACCEL = 5.2;
export const SPIN_DAMP = 4.2; // 1/s decay when input is released (rotation momentum)
export const FLIP_DAMP = 3.6;
export const ROLL_DAMP = 4.0;

export const RAIL_FRICTION = 0.05;
export const BOX_FRICTION = 0.07;

export const CRASH_IMPACT = 13.5; // m/s normal impact that always crashes
export const HARD_IMPACT = 9.0; // m/s normal impact that makes a landing sketchy
