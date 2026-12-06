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

// Air rotation is rigid-body physics (see rigid.ts): the rider leaves the lip with the angular
// momentum they wound up and carved into, it is conserved in the air, and the body shape
// (tucked / opened up) changes how fast it turns. Air control is a weak torque on top.
// Rates a full wind-up throws at take-off in the nominal air shape (rad/s):
export const WIND_SPIN = 6.5;
export const WIND_FLIP = 3.4;
export const WIND_ROLL = 3.4;
// Air-control torques (N m) from swinging the arms and hips
export const TQ_SPIN = 6;
export const TQ_FLIP = 14;
export const TQ_ROLL = 15;
export const TQ_LEAN = 9;
// Balance reflex: on its own the rider levels the skis to the snow and lines them up with the
// direction of travel, but only for small errors, slowly, and with limited strength.
export const REFLEX_TORQUE = 52; // N m to pitch / roll the body
export const REFLEX_RANGE = 1.35; // rad of tilt beyond which the rider is too lost to help it
export const REFLEX_MAX_RATE = 3.6; // rad/s of flip / roll beyond which they are committed
export const REFLEX_YAW_TORQUE = 6; // N m about the long axis
export const REFLEX_YAW_RANGE = 0.8; // rad
// Share of the ground's turning carried into the air at take-off
export const CARVE_CARRY = 0.7; // heading rate from carving
export const KICK_CARRY = 0.35; // pitch rate from the kicker's transition

export const RAIL_FRICTION = 0.05;
export const BOX_FRICTION = 0.07;
// Rail balance: an inverted pendulum about the rail. The rider's stance stiffness takes most of
// the gravity torque; what is left has to be held with A / D.
export const RAIL_FALL_ANGLE = 0.55; // rad of lean at which the rider slips off
export const RAIL_STIFFNESS = 0.45; // share of the gravity torque the stance holds on its own
export const RAIL_CONTROL = 5.0; // rad/s^2 from leaning with A / D
export const RAIL_SWITCH_TIME = 0.38; // s for a 180 switch-up

export const CRASH_IMPACT = 13.5; // m/s normal impact that always crashes
export const HARD_IMPACT = 9.0; // m/s normal impact that makes a landing sketchy
