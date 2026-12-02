import React, { useCallback, useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, {
  Defs,
  Ellipse,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import { SCALE, SCREEN_WIDTH, isTablet } from '../utils/responsive';

const cityscapeImg = require('../assets/home/golden_biryani_cityscape.png');
const realisticLeafImg = require('../assets/home/realistic_leaf.png');
const badgeWhyImg = require('../assets/home/badge_why.png');
const badgePayImg = require('../assets/home/badge_pay.png');
const badgeMoreImg = require('../assets/home/badge_more.png');
const badgeFavouriteFoodImg = require('../assets/home/badge_favourite_food.png');

const BANNER_W = isTablet ? Math.min(SCREEN_WIDTH, 680) : SCREEN_WIDTH;
const BANNER_H = Math.round(222 * SCALE);

interface DiningPricesHeroBannerProps {
  onPress?: () => void;
}

interface SteamPlumeConfig {
  id: string;
  rightOffset: number;
  width: number;
  height: number;
  duration: number;
  delay: number;
  driftX: number;
  tiltDeg: string;
  peakOpacity: number;
}

const STEAM_PLUMES: SteamPlumeConfig[] = [
  {
    id: 'plume0',
    rightOffset: 92 * SCALE,
    width: 36 * SCALE,
    height: 46 * SCALE,
    duration: 3000,
    delay: 0,
    driftX: -8 * SCALE,
    tiltDeg: '-10deg',
    peakOpacity: 0.48,
  },
  {
    id: 'plume1',
    rightOffset: 108 * SCALE,
    width: 40 * SCALE,
    height: 52 * SCALE,
    duration: 3450,
    delay: 420,
    driftX: 7 * SCALE,
    tiltDeg: '12deg',
    peakOpacity: 0.44,
  },
  {
    id: 'plume2',
    rightOffset: 82 * SCALE,
    width: 32 * SCALE,
    height: 42 * SCALE,
    duration: 2900,
    delay: 840,
    driftX: 10 * SCALE,
    tiltDeg: '8deg',
    peakOpacity: 0.42,
  },
  {
    id: 'plume3',
    rightOffset: 116 * SCALE,
    width: 38 * SCALE,
    height: 48 * SCALE,
    duration: 3300,
    delay: 1260,
    driftX: -6 * SCALE,
    tiltDeg: '-14deg',
    peakOpacity: 0.44,
  },
  {
    id: 'plume4',
    rightOffset: 98 * SCALE,
    width: 40 * SCALE,
    height: 50 * SCALE,
    duration: 3150,
    delay: 1680,
    driftX: 4 * SCALE,
    tiltDeg: '6deg',
    peakOpacity: 0.50,
  },
  {
    id: 'plume5',
    rightOffset: 88 * SCALE,
    width: 34 * SCALE,
    height: 44 * SCALE,
    duration: 3200,
    delay: 2100,
    driftX: -5 * SCALE,
    tiltDeg: '-8deg',
    peakOpacity: 0.46,
  },
  {
    id: 'plume6',
    rightOffset: 104 * SCALE,
    width: 38 * SCALE,
    height: 48 * SCALE,
    duration: 3500,
    delay: 2520,
    driftX: 8 * SCALE,
    tiltDeg: '10deg',
    peakOpacity: 0.42,
  },
  {
    id: 'plume7',
    rightOffset: 95 * SCALE,
    width: 36 * SCALE,
    height: 46 * SCALE,
    duration: 3050,
    delay: 2940,
    driftX: -3 * SCALE,
    tiltDeg: '5deg',
    peakOpacity: 0.46,
  },
];

interface FallingLeafConfig {
  id: string;
  rightOffset: number;
  width: number;
  height: number;
  duration: number;
  delay: number;
  swayAmp: number;
  fallDistance: number;
  startRotate: string;
  endRotate: string;
  flipX: boolean;
}

const FALLING_LEAVES: FallingLeafConfig[] = [
  {
    id: 'leaf0',
    rightOffset: 106 * SCALE,
    width: 20 * SCALE,
    height: 13 * SCALE,
    duration: 2700,
    delay: 0,
    swayAmp: 8 * SCALE,
    fallDistance: 108 * SCALE,
    startRotate: '-25deg',
    endRotate: '24deg',
    flipX: false,
  },
  {
    id: 'leaf1',
    rightOffset: 76 * SCALE,
    width: 18 * SCALE,
    height: 12 * SCALE,
    duration: 2950,
    delay: 420,
    swayAmp: -7 * SCALE,
    fallDistance: 112 * SCALE,
    startRotate: '20deg',
    endRotate: '-30deg',
    flipX: true,
  },
  {
    id: 'leaf2',
    rightOffset: 132 * SCALE,
    width: 19 * SCALE,
    height: 12 * SCALE,
    duration: 2550,
    delay: 860,
    swayAmp: 6 * SCALE,
    fallDistance: 106 * SCALE,
    startRotate: '-18deg',
    endRotate: '28deg',
    flipX: false,
  },
  {
    id: 'leaf3',
    rightOffset: 92 * SCALE,
    width: 17 * SCALE,
    height: 11 * SCALE,
    duration: 2800,
    delay: 1300,
    swayAmp: -8 * SCALE,
    fallDistance: 110 * SCALE,
    startRotate: '15deg',
    endRotate: '-22deg',
    flipX: true,
  },
  {
    id: 'leaf4',
    rightOffset: 118 * SCALE,
    width: 19 * SCALE,
    height: 12 * SCALE,
    duration: 3050,
    delay: 1740,
    swayAmp: 7 * SCALE,
    fallDistance: 112 * SCALE,
    startRotate: '-30deg',
    endRotate: '18deg',
    flipX: false,
  },
  {
    id: 'leaf5',
    rightOffset: 68 * SCALE,
    width: 16 * SCALE,
    height: 10 * SCALE,
    duration: 2650,
    delay: 2180,
    swayAmp: -6 * SCALE,
    fallDistance: 108 * SCALE,
    startRotate: '26deg',
    endRotate: '-16deg',
    flipX: true,
  },
  {
    id: 'leaf6',
    rightOffset: 98 * SCALE,
    width: 18 * SCALE,
    height: 12 * SCALE,
    duration: 2850,
    delay: 2580,
    swayAmp: 5 * SCALE,
    fallDistance: 107 * SCALE,
    startRotate: '-12deg',
    endRotate: '32deg',
    flipX: false,
  },
];

const AnimatedFallingLeaf: React.FC<{ config: FallingLeafConfig }> = ({ config }) => {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;
    const runLoop = () => {
      if (!active) return;
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: config.duration,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && active) {
          runLoop();
        }
      });
    };

    const startTimer = setTimeout(runLoop, config.delay);
    return () => {
      active = false;
      clearTimeout(startTimer);
      progress.stopAnimation();
    };
  }, [config.delay, config.duration, progress]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-8 * SCALE, config.fallDistance],
  });

  const translateX = progress.interpolate({
    inputRange: [0, 0.25, 0.55, 0.8, 1],
    outputRange: [0, config.swayAmp, -config.swayAmp * 0.7, config.swayAmp * 0.6, 0],
  });

  const rotate = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [config.startRotate, config.endRotate],
  });

  const scale = progress.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [0.95, 1, 0.65],
  });

  const opacity = progress.interpolate({
    inputRange: [0, 0.14, 0.74, 1],
    outputRange: [0, 0.96, 0.92, 0],
  });

  return (
    <Animated.Image
      source={realisticLeafImg}
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 6 * SCALE,
        right: Math.max(8 * SCALE, config.rightOffset - 34 * SCALE),
        width: config.width,
        height: config.height,
        resizeMode: 'contain',
        opacity,
        zIndex: 9,
        transform: [
          { translateY },
          { translateX },
          { scaleX: config.flipX ? -1 : 1 },
          { scale },
          { rotate },
        ],
      }}
    />
  );
};

const AnimatedSteamPlume: React.FC<{ config: SteamPlumeConfig }> = ({ config }) => {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;
    const runLoop = () => {
      if (!active) return;
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: config.duration,
        easing: Easing.bezier(0.25, 0.1, 0.25, 1),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && active) {
          runLoop();
        }
      });
    };

    const startTimer = setTimeout(runLoop, config.delay);
    return () => {
      active = false;
      clearTimeout(startTimer);
      progress.stopAnimation();
    };
  }, [config.delay, config.duration, progress]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [4 * SCALE, -46 * SCALE],
  });

  const translateX = progress.interpolate({
    inputRange: [0, 0.35, 0.7, 1],
    outputRange: [0, -config.driftX * 0.35, config.driftX * 0.65, config.driftX],
  });

  const scaleX = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.55, 1.05, 1.65],
  });

  const scaleY = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.65, 1.1, 1.35],
  });

  const rotate = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', config.tiltDeg],
  });

  const opacity = progress.interpolate({
    inputRange: [0, 0.2, 0.6, 1],
    outputRange: [0, config.peakOpacity, config.peakOpacity * 0.6, 0],
  });

  const gradId = `steamGrad_${config.id}`;

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: 82 * SCALE,
        right: Math.max(8 * SCALE, config.rightOffset - 18 * SCALE),
        opacity,
        transform: [{ translateY }, { translateX }, { scaleX }, { scaleY }, { rotate }],
        zIndex: 8,
      }}
    >
      <Svg width={config.width} height={config.height} viewBox="0 0 40 52">
        <Defs>
          <RadialGradient id={gradId} cx="50%" cy="48%" rx="48%" ry="46%">
            <Stop offset="0%" stopColor="#FFFDF8" stopOpacity="0.95" />
            <Stop offset="44%" stopColor="#FFF7E6" stopOpacity="0.58" />
            <Stop offset="76%" stopColor="#FFEED0" stopOpacity="0.20" />
            <Stop offset="100%" stopColor="#FFEED0" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="20" cy="24" rx="18" ry="22" fill={`url(#${gradId})`} />
      </Svg>
    </Animated.View>
  );
};

export const DiningPricesHeroBanner: React.FC<DiningPricesHeroBannerProps> = ({
  onPress,
}) => {
  const tagSway = useRef(new Animated.Value(0)).current;
  const whyAnim = useRef(new Animated.Value(0)).current;
  const payAnim = useRef(new Animated.Value(0)).current;
  const moreAnim = useRef(new Animated.Value(0)).current;
  const foodAnim = useRef(new Animated.Value(0)).current;
  const streakAnim = useRef(new Animated.Value(0)).current;
  const sparkleAnim = useRef(new Animated.Value(0)).current;
  const sheenAnim = useRef(new Animated.Value(0)).current;

  const runHeadlineSequence = useCallback(() => {
    whyAnim.setValue(0);
    payAnim.setValue(0);
    moreAnim.setValue(0);
    foodAnim.setValue(0);
    streakAnim.setValue(0);
    sparkleAnim.setValue(0);
    sheenAnim.setValue(0);

    Animated.parallel([
      Animated.timing(streakAnim, {
        toValue: 1,
        duration: 950,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      // Cinematic left-to-right fly-in + anti-clockwise circular swoop for "Why" & "Pay"
      Animated.timing(whyAnim, {
        toValue: 1,
        duration: 1320,
        easing: Easing.bezier(0.22, 0.61, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(140),
        Animated.timing(payAnim, {
          toValue: 1,
          duration: 1380,
          easing: Easing.bezier(0.22, 0.61, 0.36, 1),
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(680),
        Animated.spring(moreAnim, {
          toValue: 1,
          tension: 120,
          friction: 6.5,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(880),
        Animated.spring(foodAnim, {
          toValue: 1,
          tension: 105,
          friction: 7,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(1080),
        Animated.spring(sparkleAnim, {
          toValue: 1,
          tension: 100,
          friction: 5.5,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(1240),
        Animated.timing(sheenAnim, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [foodAnim, moreAnim, payAnim, sheenAnim, sparkleAnim, streakAnim, whyAnim]);

  useEffect(() => {
    runHeadlineSequence();
    const interval = setInterval(runHeadlineSequence, 5600);

    const swayLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(tagSway, {
          toValue: 1,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(tagSway, {
          toValue: 0,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    swayLoop.start();
    return () => {
      clearInterval(interval);
      swayLoop.stop();
    };
  }, [runHeadlineSequence, tagSway]);

  const tagRotate = tagSway.interpolate({
    inputRange: [0, 1],
    outputRange: ['-3.5deg', '2.5deg'],
  });

  const streak1X = streakAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-90 * SCALE, 220 * SCALE],
  });
  const streak2X = streakAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [220 * SCALE, -90 * SCALE],
  });
  const streakOpacity = streakAnim.interpolate({
    inputRange: [0, 0.25, 0.72, 1],
    outputRange: [0, 1, 0.9, 0],
  });

  const sheenX = sheenAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-60 * SCALE, 230 * SCALE],
  });
  const sheenOpacity = sheenAnim.interpolate({
    inputRange: [0, 0.35, 0.7, 1],
    outputRange: [0, 0.75, 0.55, 0],
  });

  const sparkleScale = sparkleAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.3, 1.25, 1],
  });
  const sparkleRotate = sparkleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-35deg', '15deg'],
  });

  /**
   * Keyframed trajectory:
   * 0.00 -> 0.40: travels from offscreen left -> right past target
   * 0.40 -> 0.85: anti-clockwise circular arc (Right -> Up -> Left -> Down -> Settle)
   * 0.85 -> 1.00: crisp settle into final rest position
   */
  const makeCinematicSwoopTransform = (anim: Animated.Value, radiusScale: number) => ({
    opacity: anim.interpolate({
      inputRange: [0, 0.14, 1],
      outputRange: [0, 1, 1],
    }),
    transform: [
      {
        translateX: anim.interpolate({
          inputRange: [0, 0.38, 0.52, 0.68, 0.82, 0.92, 1],
          outputRange: [
            -190 * SCALE,
            44 * SCALE * radiusScale,
            16 * SCALE * radiusScale,
            -26 * SCALE * radiusScale,
            -14 * SCALE * radiusScale,
            5 * SCALE,
            0,
          ],
        }),
      },
      {
        translateY: anim.interpolate({
          inputRange: [0, 0.38, 0.52, 0.68, 0.82, 0.92, 1],
          outputRange: [
            6 * SCALE,
            -4 * SCALE,
            -30 * SCALE * radiusScale,
            -18 * SCALE * radiusScale,
            14 * SCALE * radiusScale,
            3 * SCALE,
            0,
          ],
        }),
      },
      {
        scale: anim.interpolate({
          inputRange: [0, 0.38, 0.62, 0.85, 1],
          outputRange: [0.7, 1.08, 1.14, 0.97, 1],
        }),
      },
      {
        rotate: anim.interpolate({
          inputRange: [0, 0.38, 0.56, 0.74, 0.9, 1],
          outputRange: ['-14deg', '10deg', '-22deg', '-34deg', '4deg', '0deg'],
        }),
      },
    ],
  });

  const makeBadgeTransform = (anim: Animated.Value, startRotate: string) => ({
    opacity: anim,
    transform: [
      {
        translateY: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [14 * SCALE, 0],
        }),
      },
      {
        scale: anim.interpolate({
          inputRange: [0, 0.65, 1],
          outputRange: [0.45, 1.12, 1],
        }),
      },
      {
        rotate: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [startRotate, '0deg'],
        }),
      },
    ],
  });

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.94}
      onPress={onPress}
      disabled={!onPress}
    >
      {/* Golden Biryani Restaurant Cityscape Artwork */}
      <Image source={cityscapeImg} style={styles.cityscapeImg} />

      {/* Left Column: Animated Custom Badges ("Why" "Pay" "More" + "for Your Favourite Food?") + Subcopy */}
      <View style={styles.leftContent}>
        {/* Row 1: "Why" at the top */}
        <View style={styles.whyTopRow}>
          <Animated.Image
            source={badgeWhyImg}
            style={[styles.badgeWhyImg, makeCinematicSwoopTransform(whyAnim, 0.95)]}
          />
        </View>

        {/* Row 2: "Pay" and "More" stuck together below "Why" + Light Streaks + Sheen */}
        <View style={styles.letterRowWrap}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.streakBar,
              { opacity: streakOpacity, transform: [{ translateX: streak1X }] },
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.streakBarReverse,
              { opacity: streakOpacity, transform: [{ translateX: streak2X }] },
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sheenBeam,
              {
                opacity: sheenOpacity,
                transform: [{ translateX: sheenX }, { rotate: '22deg' }],
              },
            ]}
          />

          <View style={styles.badgesRow}>
            <Animated.Image
              source={badgePayImg}
              style={[styles.badgePayImg, makeCinematicSwoopTransform(payAnim, 1.08)]}
            />
            <Animated.Image
              source={badgeMoreImg}
              style={[styles.badgeMoreImg, makeBadgeTransform(moreAnim, '-5deg')]}
            />
          </View>

          <Animated.View
            pointerEvents="none"
            style={[
              styles.sparkleTopRight,
              {
                opacity: sparkleAnim,
                transform: [{ scale: sparkleScale }, { rotate: sparkleRotate }],
              },
            ]}
          >
            <Svg width={14 * SCALE} height={14 * SCALE} viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 0L14.8 9.2L24 12L14.8 14.8L12 24L9.2 14.8L0 12L9.2 9.2L12 0Z"
                fill="#FFE9A3"
              />
            </Svg>
          </Animated.View>
        </View>

        {/* Line 2: "for Your Favourite Food?" custom artwork badge */}
        <Animated.Image
          source={badgeFavouriteFoodImg}
          style={[
            styles.badgeFoodImg,
            {
              opacity: foodAnim,
              transform: [
                {
                  translateY: foodAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [10 * SCALE, 0],
                  }),
                },
                {
                  scale: foodAnim.interpolate({
                    inputRange: [0, 0.7, 1],
                    outputRange: [0.86, 1.05, 1],
                  }),
                },
              ],
            },
          ]}
        />

        {/* Supporting Subcopy */}
        <Text style={styles.subCopy}>
          Order with MyQuro and enjoy your favourite restaurant meals at{' '}
          <Text style={styles.subCopyGold}>dining prices.</Text> Save money on every order!
        </Text>
      </View>

      {/* Hanging "Restaurant Prices ✓" Tag on Right */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.hangingTagWrap,
          { transform: [{ rotate: tagRotate }] },
        ]}
      >
        <View style={styles.tagString} />
        <View style={styles.priceTag}>
          <View style={styles.tagEyelet} />
          <Text style={styles.priceTagText}>Restaurant{'\n'}Prices</Text>
          <View style={styles.tagCheckCircle}>
            <Svg width={9 * SCALE} height={9 * SCALE} viewBox="0 0 12 12" fill="none">
              <Path
                d="M2.5 6.2L5 8.7L9.5 3.5"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
        </View>
      </Animated.View>

      {/* Continuous Falling Realistic Basil Leaf Rain onto Biryani */}
      {FALLING_LEAVES.map((leaf) => (
        <AnimatedFallingLeaf key={leaf.id} config={leaf} />
      ))}

      {/* Soft Feathered Rising Vapor Plumes */}
      {STEAM_PLUMES.map((plume) => (
        <AnimatedSteamPlume key={plume.id} config={plume} />
      ))}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    width: BANNER_W,
    height: BANNER_H,
    alignSelf: 'center',
    marginTop: 2 * SCALE,
    marginBottom: 0,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  cityscapeImg: {
    position: 'absolute',
    right: -46 * SCALE,
    bottom: 0,
    width: Math.round(BANNER_H * 1.26 * 1.5),
    height: Math.round(BANNER_H * 1.26),
    resizeMode: 'contain',
    zIndex: 1,
  },
  leftContent: {
    width: '67%',
    height: '100%',
    paddingTop: 4 * SCALE,
    paddingBottom: 10 * SCALE,
    paddingLeft: 16 * SCALE,
    paddingRight: 2 * SCALE,
    justifyContent: 'flex-start',
    zIndex: 5,
  },
  whyTopRow: {
    alignSelf: 'flex-start',
    marginBottom: -4 * SCALE,
  },
  letterRowWrap: {
    position: 'relative',
    alignSelf: 'flex-start',
    overflow: 'visible',
    paddingVertical: 1 * SCALE,
    marginBottom: 0,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgeWhyImg: {
    width: 132 * SCALE,
    height: 46 * SCALE,
    resizeMode: 'contain',
  },
  badgePayImg: {
    width: 108 * SCALE,
    height: 51 * SCALE,
    resizeMode: 'contain',
  },
  badgeMoreImg: {
    width: 136 * SCALE,
    height: 48 * SCALE,
    resizeMode: 'contain',
    marginLeft: -10 * SCALE,
  },
  badgeFoodImg: {
    width: 240 * SCALE,
    height: 58 * SCALE,
    resizeMode: 'contain',
    marginTop: -5 * SCALE,
    marginBottom: 4 * SCALE,
  },
  streakBar: {
    position: 'absolute',
    top: 10 * SCALE,
    left: 0,
    width: 56 * SCALE,
    height: 3 * SCALE,
    borderRadius: 2,
    backgroundColor: '#FFF3C4',
    shadowColor: '#FFE082',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 6,
    zIndex: 10,
  },
  streakBarReverse: {
    position: 'absolute',
    bottom: 6 * SCALE,
    left: 0,
    width: 44 * SCALE,
    height: 2 * SCALE,
    borderRadius: 2,
    backgroundColor: '#FFE082',
    zIndex: 10,
  },
  sheenBeam: {
    position: 'absolute',
    top: -10 * SCALE,
    left: 0,
    width: 18 * SCALE,
    height: 54 * SCALE,
    backgroundColor: 'rgba(255, 250, 224, 0.35)',
    zIndex: 10,
  },
  sparkleTopRight: {
    position: 'absolute',
    top: 0,
    right: 0,
    zIndex: 11,
  },
  subCopy: {
    fontFamily: 'Urbanist-Medium',
    fontSize: 11 * SCALE,
    lineHeight: 15 * SCALE,
    color: '#FFF5DB',
    maxWidth: '94%',
    textShadowColor: 'rgba(20, 12, 2, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  subCopyGold: {
    fontFamily: 'Urbanist-Bold',
    color: '#FFE082',
  },
  hangingTagWrap: {
    position: 'absolute',
    top: 0,
    right: 12 * SCALE,
    alignItems: 'center',
    zIndex: 9,
  },
  tagString: {
    width: 1.5,
    height: 15 * SCALE,
    backgroundColor: '#C9B48C',
  },
  priceTag: {
    backgroundColor: '#FFF5DD',
    borderWidth: 1.2,
    borderColor: '#D6B676',
    borderRadius: 10 * SCALE,
    paddingTop: 12 * SCALE,
    paddingBottom: 7 * SCALE,
    paddingHorizontal: 8 * SCALE,
    alignItems: 'center',
    shadowColor: '#2A1802',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  tagEyelet: {
    position: 'absolute',
    top: 4 * SCALE,
    width: 6 * SCALE,
    height: 6 * SCALE,
    borderRadius: 3 * SCALE,
    backgroundColor: '#5B4014',
    borderWidth: 1.2,
    borderColor: '#C59A46',
  },
  priceTagText: {
    fontFamily: 'Urbanist-Bold',
    fontSize: 8.5 * SCALE,
    lineHeight: 10.5 * SCALE,
    color: '#221503',
    textAlign: 'center',
    marginBottom: 4 * SCALE,
  },
  tagCheckCircle: {
    width: 14 * SCALE,
    height: 14 * SCALE,
    borderRadius: 7 * SCALE,
    backgroundColor: '#4A6E12',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
