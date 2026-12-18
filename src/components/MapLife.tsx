/**
 * The small things that move on the campaign map: chimney and volcano
 * smoke, flames, wisps in Jake's wood, glints on the water, the waterfall,
 * embers in the lava and stars that blink.
 *
 * The map itself is one still painting. Where these things are comes from
 * scripts/map/build_overworld.py (`life` in src/campaign/overworld.json);
 * this lays a few "pixels" over each, sized to the painting's own pixels,
 * and animates them. Everything runs off a handful of looping clocks, each
 * thing a little out of step with the next.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import OVERWORLD from '../campaign/overworld.json';

const LIFE = OVERWORLD.life;
/** One pixel of the painting, in map units. */
const PX = LIFE.pixel;

/** How long each clock takes to go round, in ms. */
const CLOCKS = { flame: 520, fall: 900, glint: 2300, star: 3700, smoke: 4200, wisp: 5300 };
type Clock = keyof typeof CLOCKS;

/**
 * A value that follows `shape` (given 0 to 1, once round the clock) but
 * starts `offset` of the way in, so things sharing a clock don't move as one.
 */
function phased(
  clock: Animated.Value,
  offset: number,
  shape: (t: number) => number,
  steps = 8,
) {
  const wrap = 1 - offset; // where this thing's own loop starts over
  const at = new Set<number>();
  for (let i = 0; i <= steps; i++) at.add(i / steps);
  if (offset > 0.001 && offset < 0.999) {
    at.add(wrap - 0.0001);
    at.add(wrap);
  }
  const inputRange = [...at].sort((a, b) => a - b);
  const outputRange = inputRange.map((t) => {
    const own = t + offset;
    return shape(own >= 1 ? own - 1 : own);
  });
  return clock.interpolate({ inputRange, outputRange });
}

/** Up and back down again within `from`..`to` of the loop; 0 outside it. */
const bump = (from: number, to: number, peak = 1) => (t: number) => {
  if (t <= from || t >= to) return 0;
  const mid = (from + to) / 2;
  return peak * (t < mid ? (t - from) / (mid - from) : (to - t) / (to - mid));
};

/** A fraction that looks random but is the same every time for item `i`. */
const scatter = (i: number, salt = 0) => ((i * 7 + salt * 3) % 10) / 10;

function MapLife({ k, running }: { k: number; running: boolean }) {
  const clocks = useRef(
    Object.fromEntries(
      Object.keys(CLOCKS).map((name) => [name, new Animated.Value(0)]),
    ) as Record<Clock, Animated.Value>,
  ).current;

  useEffect(() => {
    if (!running) return;
    const loops = (Object.keys(CLOCKS) as Clock[]).map((name) => {
      clocks[name].setValue(0);
      // Looped as a sequence of one: a bare timing that asks for the native
      // driver plays once and stops where there isn't one (the web build).
      return Animated.loop(
        Animated.sequence([
          Animated.timing(clocks[name], {
            toValue: 1,
            duration: CLOCKS[name],
            easing: Easing.linear,
            useNativeDriver: Platform.OS !== 'web',
          }),
        ]),
      );
    });
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [running, clocks]);

  const px = PX * k; // one painted pixel, in screen points

  const things = useMemo(() => {
    const out: React.ReactNode[] = [];
    /** A block of painted pixels at a map position. */
    const dot = (
      key: string,
      x: number,
      y: number,
      size: number,
      color: string,
      style: object,
    ) =>
      out.push(
        <Animated.View
          key={key}
          style={[
            styles.dot,
            { left: x * k, top: y * k, width: size * px, height: size * px, backgroundColor: color },
            style,
          ]}
        />,
      );

    // Stars go dark for a moment.
    LIFE.stars.forEach(([x, y], i) =>
      dot(`star${i}`, x, y, 1, '#2a2a48', {
        opacity: phased(clocks.star, scatter(i), bump(0.1, 0.3, 0.85)),
      }),
    );

    // Light catches the water.
    LIFE.glints.forEach(([x, y], i) =>
      dot(`glint${i}`, x, y, 1, '#f0f8ff', {
        opacity: phased(clocks.glint, scatter(i, i % 3), bump(0.05, 0.4, 0.95)),
      }),
    );

    // The lava glows hotter here and there.
    LIFE.embers.forEach(([x, y], i) =>
      dot(`ember${i}`, x, y, 1, '#fff4b4', {
        opacity: phased(clocks.glint, scatter(i, 2), bump(0.2, 0.7, 0.9)),
      }),
    );

    // Flames lick up: two flickers a beat apart.
    LIFE.fires.forEach(([x, y], i) => {
      dot(`fireA${i}`, x - PX, y, 2, '#fff4b4', {
        opacity: phased(clocks.flame, scatter(i), bump(0, 0.6, 0.9)),
        transform: [{ translateY: phased(clocks.flame, scatter(i), (t) => -t * px) }],
      });
      dot(`fireB${i}`, x, y - PX, 1, '#fcc446', {
        opacity: phased(clocks.flame, scatter(i, 5), bump(0.2, 1, 1)),
        transform: [{ translateY: phased(clocks.flame, scatter(i, 5), (t) => -t * 2 * px) }],
      });
    });

    // Wisps drift and breathe.
    LIFE.wisps.forEach(([x, y], i) => {
      const offset = scatter(i, 1);
      const drift = {
        transform: [
          { translateX: phased(clocks.wisp, offset, (t) => Math.sin(t * 2 * Math.PI) * 3 * px, 12) },
          { translateY: phased(clocks.wisp, offset, (t) => Math.cos(t * 2 * Math.PI) * 2 * px, 12) },
        ],
      };
      dot(`wispGlow${i}`, x - PX, y - PX, 3, '#96f0dc', {
        ...drift,
        opacity: phased(clocks.wisp, offset, (t) => 0.15 + 0.3 * Math.sin(t * Math.PI), 12),
      });
      dot(`wisp${i}`, x, y, 1, '#ffffff', {
        ...drift,
        opacity: phased(clocks.wisp, offset, (t) => 0.4 + 0.6 * Math.sin(t * Math.PI), 12),
      });
    });

    // Smoke: three puffs from each chimney, rising, spreading and thinning.
    LIFE.smoke.forEach(([x, y, size], i) => {
      const big = size > 1; // the volcano
      for (let puff = 0; puff < 3; puff++) {
        const offset = (puff / 3 + scatter(i) * 0.3) % 1;
        dot(`smoke${i}-${puff}`, x - (size * PX) / 2, y - size * PX, size * 2, big ? '#605a62' : '#c2c8de', {
          opacity: phased(clocks.smoke, offset, bump(0, 1, big ? 0.9 : 0.75)),
          transform: [
            { translateX: phased(clocks.smoke, offset, (t) => t * 3 * size * px) },
            { translateY: phased(clocks.smoke, offset, (t) => -t * 13 * size * px) },
            { scale: phased(clocks.smoke, offset, (t) => 0.6 + t) },
          ],
        });
      }
    });

    return out;
  }, [k, px, clocks]);

  // The waterfall: streaks of blue running down its white face.
  const fall = LIFE.waterfall;
  const streaks = useMemo(
    () =>
      [0, 2, 4, 6, 1, 5].map((column, i) => (
        <Animated.View
          key={i}
          style={[
            styles.dot,
            {
              left: column * px,
              top: -3 * px,
              width: px,
              height: 3 * px,
              // blue on the white of the fall, so the movement shows
              backgroundColor: i % 2 ? '#68b0f6' : '#3a80e4',
              opacity: 0.85,
              transform: [
                {
                  translateY: phased(clocks.fall, (i * 0.37) % 1, (t) => t * (fall.height * k + 3 * px)),
                },
              ],
            },
          ]}
        />
      )),
    [k, px, clocks, fall.height],
  );

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {things}
      <View
        style={{
          position: 'absolute',
          left: fall.x * k,
          top: fall.y * k,
          width: fall.width * k,
          height: fall.height * k,
          overflow: 'hidden',
        }}
      >
        {streaks}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute' },
});

export default memo(MapLife);
