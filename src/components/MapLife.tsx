/**
 * The small things that move on the campaign map: chimney and volcano
 * smoke, flames, wisps in Jake's wood, the river's current, glints on the
 * water, the waterfall, embers and bubbles in the lava, the windmill's
 * sails, banners, birds crossing and stars that blink. The chimney smoke and the sails are drawn
 * here, not in the painting.
 *
 * The map itself is one still painting. Where these things are comes from
 * scripts/map/build_overworld.py (`life` in src/campaign/overworld.json);
 * this lays a few "pixels" over each, sized to the painting's own pixels,
 * and animates them. Everything runs off a handful of looping clocks, each
 * thing a little out of step with the next.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

const SAILS_IMAGE = require('../../assets/map/sails.png');
import OVERWORLD from '../campaign/overworld.json';

const LIFE = OVERWORLD.life;
/** One pixel of the painting, in map units. */
const PX = LIFE.pixel;

/** How long each clock takes to go round, in ms. */
const CLOCKS = { flame: 520, flap: 640, cloth: 1500, bird: 46000, bubble: 1900, mill: 9000, fall: 900, glint: 2300, flow: 2100, star: 3700, smoke: 4200, wisp: 5300 };
type Clock = keyof typeof CLOCKS;

/** Birds: when in the crossing each sets off (0 to 1), the height it flies
 *  at (map units) and its place in its flock (painted pixels). */
const BIRDS: [number, number, number, number][] = [
  [0, 1500, 0, 0], [0, 1500, -6, 4], [0, 1500, -7, -5],
  [0.45, 2350, 0, 0], [0.45, 2350, -7, 3],
  [0.75, 800, 0, 0], [0.75, 800, -5, -4], [0.75, 800, -11, 1],
];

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

/** `running` false holds everything still (out of view, or reduced motion). */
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

    // Banners stir: a fold of shadow crosses the cloth.
    LIFE.banners.forEach(([x, y], i) =>
      out.push(
        <Animated.View
          key={`banner${i}`}
          style={[
            styles.dot,
            {
              left: x * k,
              top: y * k,
              width: px,
              height: 10 * px,
              backgroundColor: '#000000',
              opacity: phased(clocks.cloth, scatter(i, 3), bump(0, 1, 0.3)),
              transform: [{ translateX: phased(clocks.cloth, scatter(i, 3), (t) => t * 5 * px) }],
            },
          ]}
        />,
      ),
    );

    // The lava bubbles: a bubble swells in each pool, bursts with a flash,
    // and another starts somewhere else in it.
    LIFE.bubbles.forEach(([x, y, r], i) => {
      [[-0.5, -0.2], [0.45, 0.25], [0, -0.35]].slice(0, r > 4 ? 3 : 2).forEach(([ox, oy], b) => {
        const offset = (scatter(i, b) + b * 0.37) % 1;
        const bx = x + Math.round(ox * r * 1.2) * PX;
        const by = y + Math.round(oy * r) * PX;
        dot(`bubble${i}-${b}`, bx - PX, by - PX, 2, '#fff4b4', {
          borderRadius: px,
          // a dark rim, so it shows against the glow of the pool
          borderWidth: px / 2,
          borderColor: '#cc3c16',
          opacity: phased(clocks.bubble, offset, (t) => (t < 0.6 ? 1 : 0)),
          transform: [{ scale: phased(clocks.bubble, offset, (t) => (t < 0.6 ? 0.3 + t * 1.6 : 0.3)) }],
        });
        dot(`burst${i}-${b}`, bx - 2 * PX, by - 2 * PX, 4, 'transparent', {
          borderRadius: 2 * px,
          borderWidth: px / 2,
          borderColor: '#cc3c16',
          opacity: phased(clocks.bubble, offset, bump(0.58, 0.82, 0.85), 12),
          transform: [{ scale: phased(clocks.bubble, offset, (t) => 0.5 + Math.max(0, t - 0.58) * 2.5, 12) }],
        });
      });
    });

    // The river runs: ripples ride the current a little way, then fade.
    LIFE.flow.forEach((run, i) => {
      const offset = scatter(i, i % 4);
      const along = [0, 1 / 3, 2 / 3, 1];
      const ride = (axis: 0 | 1) => (t: number) => {
        const n = Math.min(2, Math.floor(t * 3));
        const f = (t - along[n]) * 3;
        return (run[n][axis] + (run[n + 1][axis] - run[n][axis]) * f - run[0][axis]) * k;
      };
      out.push(
        <Animated.View
          key={`flow${i}`}
          style={[
            styles.dot,
            {
              left: run[0][0] * k,
              top: run[0][1] * k,
              width: 2 * px,
              height: 2 * px,
              backgroundColor: i % 3 ? '#c4e6ff' : '#ffffff',
              opacity: phased(clocks.flow, offset, bump(0, 1, 0.9), 9),
              transform: [
                { translateX: phased(clocks.flow, offset, ride(0), 9) },
                { translateY: phased(clocks.flow, offset, ride(1), 9) },
              ],
            },
          ]}
        />,
      );
    });

    // Smoke: puffs leave each chimney one after another, swell as they
    // rise, lean with the wind and thin away. (The volcano's is dark and
    // three times the size.)
    const PUFFS = 4;
    LIFE.smoke.forEach(([x, y, size], i) => {
      const big = size > 1;
      const wide = big ? size * 2 : 3; // a puff's width as it leaves, in painted pixels
      for (let puff = 0; puff < PUFFS; puff++) {
        const offset = (puff / PUFFS + scatter(i) * 0.2) % 1;
        dot(
          `smoke${i}-${puff}`,
          x - (wide * PX) / 2,
          y - wide * PX,
          wide,
          big ? (puff % 2 ? '#605a62' : '#484248') : puff % 2 ? '#e6eaf6' : '#c2c8de',
          {
            borderRadius: px,
            // there from the start, gone by the top
            opacity: phased(clocks.smoke, offset, (t) => (t < 0.1 ? t / 0.1 : 1 - ((t - 0.1) / 0.9) ** 2), 10),
            transform: [
              {
                translateX: phased(
                  clocks.smoke,
                  offset,
                  (t) => (t * 5 + Math.sin(t * 2 * Math.PI) * 1.2) * size * px,
                ),
              },
              { translateY: phased(clocks.smoke, offset, (t) => -t * 15 * size * px) },
              { scale: phased(clocks.smoke, offset, (t) => 0.7 + t * 1.2) },
            ],
          },
        );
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

  // Birds cross the land now and then, a few at a time, wings beating.
  const birds = useMemo(() => {
    const span = OVERWORLD.width * k + 80 * px;
    return BIRDS.map(([start, y, dx, dy], i) => {
      const wing = (up: boolean) => phased(clocks.flap, scatter(i), (t) => ((t < 0.5) === up ? 1 : 0));
      const part = (key: string, col: number, row: number, opacity?: Animated.AnimatedInterpolation<number>) => (
        <Animated.View
          key={key}
          style={[
            styles.dot,
            { left: col * px, top: row * px, width: px, height: px, backgroundColor: '#181820' },
            opacity ? { opacity } : null,
          ]}
        />
      );
      return (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: -40 * px + dx * px,
            top: y * k + dy * px,
            transform: [
              { translateX: phased(clocks.bird, start, (t) => t * span, 2) },
              { translateY: phased(clocks.bird, start, (t) => Math.sin(t * 9 * Math.PI) * 6 * px, 36) },
            ],
          }}
        >
          {part('body', 1, 1)}
          {part('lu', 0, 0, wing(true))}
          {part('ru', 2, 0, wing(true))}
          {part('ld', 0, 2, wing(false))}
          {part('rd', 2, 2, wing(false))}
        </Animated.View>
      );
    });
  }, [k, px, clocks]);

  // The windmill's sails, turning about the hub.
  const sails = LIFE.sailsSize * k;
  const turn = useMemo(
    () => clocks.mill.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }),
    [clocks],
  );

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {things}
      {birds}
      {LIFE.sails.map(([x, y], i) => (
        <Animated.Image
          key={i}
          source={SAILS_IMAGE}
          style={{
            position: 'absolute',
            left: (x + PX / 2) * k - sails / 2,
            top: (y + PX / 2) * k - sails / 2,
            width: sails,
            height: sails,
            transform: [{ rotate: turn }],
          }}
        />
      ))}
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
