import { motion } from 'framer-motion';

interface CompassDialProps {
  targetBearing: number; // degrees to target
  deviceHeading: number; // device compass heading
  onTrack: boolean; // within ±5° of target
}

export default function CompassDial({ targetBearing, deviceHeading, onTrack }: CompassDialProps) {
  // The dial shows the relative bearing: where the target is relative to where the phone points
  const relativeBearing = (targetBearing - deviceHeading + 360) % 360;

  // Tick marks every 30°
  const ticks = Array.from({ length: 12 }, (_, i) => i * 30);
  const cardinals: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

  return (
    <div className="relative flex items-center justify-center" style={{ width: '300px', height: '300px' }}>
      {/* Outer ring */}
      <div className="absolute inset-0 rounded-full border-2 border-border shadow-instrument" />

      {/* Rotating dial with ticks */}
      <motion.div
        className="absolute inset-3"
        animate={{ rotate: -deviceHeading }}
        transition={{ type: 'tween', duration: 0.3, ease: [0.2, 0.0, 0, 1.0] }}
        style={{ willChange: 'transform' }}
      >
        {ticks.map((deg) => (
          <div
            key={deg}
            className="absolute inset-0 flex justify-center"
            style={{ transform: `rotate(${deg}deg)` }}
          >
            <div
              className={`w-0.5 ${cardinals[deg] ? 'h-5' : 'h-3'} ${
                deg === 0 ? 'bg-destructive' : 'bg-muted-foreground'
              }`}
            />
            {cardinals[deg] && (
              <span
                className="absolute top-6 font-label text-muted-foreground"
                style={{ transform: `rotate(${-deg + deviceHeading}deg)` }}
              >
                {cardinals[deg]}
              </span>
            )}
          </div>
        ))}
      </motion.div>

      {/* Fixed needle at 12 o'clock */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10">
        <div className={`w-1 h-8 rounded-full transition-colors duration-150 ${
          onTrack ? 'bg-primary' : 'bg-foreground'
        }`} />
      </div>

      {/* Target pointer (Classic red/white compass needle style) */}
      <motion.div
        className="absolute inset-6 flex justify-center"
        animate={{ rotate: relativeBearing }}
        transition={{ type: 'tween', duration: 0.3, ease: [0.2, 0.0, 0, 1.0] }}
        style={{ willChange: 'transform' }}
      >
        <div className="flex flex-col items-center justify-center h-full relative">
          {/* North/Target pointing end (Red) */}
          <div className="absolute top-0 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-b-[60px]"
            style={{ borderBottomColor: onTrack ? 'hsl(142, 70%, 45%)' : '#ef4444' }}
          />
          {/* South/Tail pointing end (White/Foreground) */}
          <div className="absolute bottom-0 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[60px] border-t-foreground"
          />
        </div>
      </motion.div>

      {/* Center dot */}
      <div className={`w-4 h-4 rounded-full z-20 transition-colors duration-150 ${
        onTrack ? 'bg-primary' : 'bg-accent'
      }`} />
    </div>
  );
}
