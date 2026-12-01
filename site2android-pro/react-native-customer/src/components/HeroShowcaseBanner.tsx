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
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { ArrowRight, Sparkles } from 'lucide-react-native';
import { SCALE } from '../utils/responsive';

const imgPizza = require('../assets/hero_floating_pizza.png');
const imgBurger = require('../assets/hero_floating_burger.png');

interface HeroShowcaseBannerProps {
  width: number;
  height: number;
  onPress: () => void;
}

const HEADLINE_TOP = ['F', 'R', 'E', 'S', 'H', 'L', 'Y'];
const HEADLINE_BOTTOM = ['C', 'R', 'A', 'F', 'T', 'E', 'D'];

export const HeroShowcaseBanner: React.FC<HeroShowcaseBannerProps> = ({
  width,
  height,
  onPress,
}) => {
  const clocheFloatAnim = useRef(new Animated.Value(0)).current;
  const foodBobAnim = useRef(new Animated.Value(0)).current;
  const sheenSweepAnim = useRef(new Animated.Value(0)).current;
  const sparklePulseAnim = useRef(new Animated.Value(0)).current;
  const headlinePopAnim = useRef(new Animated.Value(0)).current;

  const triggerHeadlinePop = useCallback(() => {
    headlinePopAnim.setValue(0);
    Animated.spring(headlinePopAnim, {
      toValue: 1,
      tension: 85,
      friction: 7,
      useNativeDriver: true,
    }).start();
  }, [headlinePopAnim]);

  useEffect(() => {
    triggerHeadlinePop();

    const clocheLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(clocheFloatAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(clocheFloatAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const foodLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(foodBobAnim, {
          toValue: 1,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(foodBobAnim, {
          toValue: 0,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const sheenLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1800),
        Animated.timing(sheenSweepAnim, {
          toValue: 1,
          duration: 1150,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sheenSweepAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );

    const sparkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparklePulseAnim, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sparklePulseAnim, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );

    clocheLoop.start();
    foodLoop.start();
    sheenLoop.start();
    sparkleLoop.start();

    return () => {
      clocheLoop.stop();
      foodLoop.stop();
      sheenLoop.stop();
      sparkleLoop.stop();
    };
  }, [clocheFloatAnim, foodBobAnim, sheenSweepAnim, sparklePulseAnim, triggerHeadlinePop]);

  // Smooth interpolations
  const clocheLiftY = clocheFloatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [10 * SCALE, -9 * SCALE],
  });
  const clocheTilt = clocheFloatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-4deg'],
  });

  const pizzaY = foodBobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-6 * SCALE, 6 * SCALE],
  });
  const pizzaRot = foodBobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-14deg', '-6deg'],
  });

  const burgerY = foodBobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [6 * SCALE, -6 * SCALE],
  });
  const burgerRot = foodBobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['8deg', '15deg'],
  });

  const sheenX = sheenSweepAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-width * 0.4, width * 1.25],
  });

  const sparkleScale = sparklePulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.75, 1.2],
  });
  const sparkleOpacity = sparklePulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 1],
  });

  const headlineScale = headlinePopAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.88, 1],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.94}
      onPress={() => {
        triggerHeadlinePop();
        onPress();
      }}
      style={[styles.bannerOuter, { width, height }]}
    >
      {/* Clipped Main Showcase Card Canvas */}
      <View style={[styles.bannerClip, { width, height }]}>
        {/* 1. Background Spotlight Cone, Gold Radial Aura, Lightning & Stage */}
        <Svg
          width={width}
          height={height}
          viewBox="0 0 360 202"
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Defs>
            <ClipPath id="heroClip">
              <Rect x="0" y="0" width="360" height="202" rx="22" />
            </ClipPath>
            <LinearGradient id="heroCardBg" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#1B1304" />
              <Stop offset="55%" stopColor="#100B03" />
              <Stop offset="100%" stopColor="#070501" />
            </LinearGradient>
            <RadialGradient id="heroStageGlow" gradientUnits="userSpaceOnUse" cx="268" cy="112" r="128">
              <Stop offset="0%" stopColor="#F5C451" stopOpacity="0.34" />
              <Stop offset="45%" stopColor="#DEA430" stopOpacity="0.14" />
              <Stop offset="100%" stopColor="#070501" stopOpacity="0" />
            </RadialGradient>
            <LinearGradient id="heroBeam" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FFF4C4" stopOpacity="0.30" />
              <Stop offset="55%" stopColor="#DEA430" stopOpacity="0.11" />
              <Stop offset="100%" stopColor="#070501" stopOpacity="0" />
            </LinearGradient>
            <LinearGradient id="heroPedestalTop" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#F5C451" />
              <Stop offset="60%" stopColor="#DEA430" />
              <Stop offset="100%" stopColor="#B07615" />
            </LinearGradient>
            <LinearGradient id="heroPlateGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FFFFFF" />
              <Stop offset="85%" stopColor="#FAF6EE" />
              <Stop offset="100%" stopColor="#E5D9BF" />
            </LinearGradient>
          </Defs>

          <G clipPath="url(#heroClip)">
            {/* Dark Carbon-Gold Card Base */}
            <Rect x="0" y="0" width="360" height="202" rx="22" fill="url(#heroCardBg)" />

            {/* Right-Side Warm Aura + Top-Down Spotlight Beam */}
            <Circle cx="268" cy="112" r="128" fill="url(#heroStageGlow)" />
            <Path d="M 224 0 L 312 0 L 348 148 L 188 148 Z" fill="url(#heroBeam)" />

            {/* Subtle Diagonal Lightning Stripes Across Center */}
            <Path
              d="M 152 108 L 194 114 L 186 121 L 214 124 L 188 131 L 195 125 L 152 120 Z"
              fill="#DEA430"
              opacity="0.24"
            />

            {/* ── 3D Mini Gold Pedestal + Ivory Ceramic Plate (Top 10 Inspired) ── */}
            {/* Ground shadow */}
            <Ellipse cx="266" cy="162" rx="76" ry="28" fill="#000000" opacity="0.6" />
            {/* Extruded 3D dark bronze rim */}
            <Ellipse cx="266" cy="156" rx="76" ry="29" fill="#5C3D07" />
            <Rect x="190" y="149" width="152" height="7" fill="#5C3D07" />
            {/* Main bright gold oval disc */}
            <Ellipse
              cx="266"
              cy="149"
              rx="76"
              ry="29"
              fill="url(#heroPedestalTop)"
              stroke="#FDE08D"
              strokeWidth="1.2"
            />
            {/* Halftone dot ring on gold disc */}
            <Ellipse
              cx="266"
              cy="149"
              rx="69"
              ry="25"
              fill="none"
              stroke="#6E4808"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeDasharray="0.1 7"
              opacity="0.45"
            />
            {/* Plate shadow */}
            <Ellipse cx="266" cy="151" rx="54" ry="20" fill="#3D2703" opacity="0.45" />
            {/* White Ceramic Plate */}
            <Ellipse cx="266" cy="148" rx="52" ry="19" fill="#D6C7A9" />
            <Ellipse cx="266" cy="145" rx="52" ry="18.5" fill="url(#heroPlateGrad)" />
            <Ellipse
              cx="266"
              cy="145"
              rx="42"
              ry="14"
              fill="#FFFDF9"
              stroke="#E8DFCE"
              strokeWidth="1"
            />
          </G>
        </Svg>

        {/* 2. Sweeping Diagonal Glassy Sheen Band */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sheenBand,
            {
              height: height * 1.6,
              transform: [{ translateX: sheenX }, { rotate: '24deg' }],
            },
          ]}
        />

        {/* 3. Animated Lifting Black Cloche + Butler Hand above 3D Pedestal */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.clocheFloatLayer,
            {
              width,
              height,
              transform: [{ translateY: clocheLiftY }, { rotate: clocheTilt }],
            },
          ]}
        >
          <Svg width={width} height={height} viewBox="0 0 360 202">
            {/* Glossy Black Cloche Dome above the 3D Gold Plate */}
            <Path
              d="M 218 112 C 218 76 240 60 266 60 C 292 60 314 76 314 112 Z"
              fill="#121212"
              stroke="#050505"
              strokeWidth="1.2"
            />
            {/* Glossy highlight arc */}
            <Path
              d="M 230 100 C 234 80 247 70 261 67"
              stroke="rgba(255,255,255,0.44)"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
            {/* Cloche rim */}
            <Rect x="213" y="110" width="106" height="5" rx="2.5" fill="#1F1F1F" />
            {/* Cloche top knob */}
            <Circle cx="266" cy="56" r="4.2" fill="#121212" />

            {/* Butler White-Gloved Hand pinching knob from top-right */}
            <Path
              d="M 261 54 C 254 50 255 41 264 38 C 275 35 290 36 302 41 L 320 42 L 319 56 L 296 55 C 286 54 277 56 270 54 Z"
              fill="#FFFFFF"
              stroke="#111111"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <Path
              d="M 270 46 C 276 46 282 48 285 50"
              stroke="#111111"
              strokeWidth="1.3"
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M 318 40 L 328 40 L 327 58 L 317 57 Z"
              fill="#FFFFFF"
              stroke="#111111"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <Path d="M 327 37 L 364 33 L 364 60 L 326 59 Z" fill="#0D0D0D" />
          </Svg>
        </Animated.View>

        {/* 4. Twinkling Accent Diamond Sparkles around Showcase */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sparkleTopCenter,
            { opacity: sparkleOpacity, transform: [{ scale: sparkleScale }] },
          ]}
        >
          <Sparkles size={15 * SCALE} color="#F5C451" />
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sparkleBottomStage,
            { opacity: sparkleOpacity, transform: [{ scale: sparkleScale }] },
          ]}
        >
          <Sparkles size={12 * SCALE} color="#FFFFFF" />
        </Animated.View>

        {/* 5. Left-Side Editorial Typography + Outlined Hero Headline + 3D CTA */}
        <Animated.View
          style={[
            styles.leftContentCol,
            { transform: [{ scale: headlineScale }] },
          ]}
        >
          <View style={styles.eyebrowPill}>
            <Sparkles size={10 * SCALE} color="#000000" />
            <Text style={styles.eyebrowText}>MYQURO ORIGINALS</Text>
          </View>

          {/* 3D Outlined Display Headline (Zero TSpan bugs) */}
          <View style={styles.headlineStack}>
            <View style={styles.wordRow}>
              {HEADLINE_TOP.map((ch, idx) => (
                <Svg key={idx} width={16 * SCALE} height={24 * SCALE} viewBox="0 0 18 26">
                  <SvgText
                    x="9"
                    y="22"
                    textAnchor="middle"
                    fill="#1D1403"
                    stroke="#1D1403"
                    strokeWidth="5"
                    strokeLinejoin="round"
                    fontSize="20"
                    fontWeight="900"
                  >
                    {ch}
                  </SvgText>
                  <SvgText
                    x="9"
                    y="20.5"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="20"
                    fontWeight="900"
                  >
                    {ch}
                  </SvgText>
                </Svg>
              ))}
            </View>
            <View style={styles.wordRow}>
              {HEADLINE_BOTTOM.map((ch, idx) => (
                <Svg key={idx} width={16 * SCALE} height={24 * SCALE} viewBox="0 0 18 26">
                  <SvgText
                    x="9"
                    y="22"
                    textAnchor="middle"
                    fill="#1D1403"
                    stroke="#1D1403"
                    strokeWidth="5"
                    strokeLinejoin="round"
                    fontSize="20"
                    fontWeight="900"
                  >
                    {ch}
                  </SvgText>
                  <SvgText
                    x="9"
                    y="20.5"
                    textAnchor="middle"
                    fill="#F5C451"
                    fontSize="20"
                    fontWeight="900"
                  >
                    {ch}
                  </SvgText>
                </Svg>
              ))}
            </View>
          </View>

          <Text style={styles.subtitleText} numberOfLines={2}>
            Top dishes & newly launched picks near you
          </Text>

          {/* 3D Tactile CTA Pill matching Top 10 / Newly Launched */}
          <View style={styles.ctaOuter}>
            <View style={styles.ctaLip} />
            <View style={styles.ctaFace}>
              <Text style={styles.ctaText}>EXPLORE MENU</Text>
              <ArrowRight size={13 * SCALE} color="#F5C451" strokeWidth={2.8} />
            </View>
          </View>
        </Animated.View>
      </View>

      {/* 6. Floating 3D Food Props Extending Softly Beyond Card Borders */}
      <Animated.Image
        source={imgPizza}
        style={[
          styles.floatingPizza,
          {
            left: Math.round(width * 0.46),
            width: height * 0.30,
            height: height * 0.30,
            transform: [{ translateY: pizzaY }, { rotate: pizzaRot }],
          },
        ]}
      />
      <Animated.Image
        source={imgBurger}
        style={[
          styles.floatingBurger,
          {
            width: height * 0.38,
            height: height * 0.38,
            transform: [{ translateY: burgerY }, { rotate: burgerRot }],
          },
        ]}
      />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  bannerOuter: {
    marginHorizontal: 14,
    marginTop: 6,
    marginBottom: 14,
    position: 'relative',
    overflow: 'visible',
    zIndex: 1,
  },
  bannerClip: {
    borderRadius: 22 * SCALE,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(222, 164, 48, 0.45)',
    backgroundColor: '#0A0702',
    position: 'relative',
  },
  sheenBand: {
    position: 'absolute',
    top: -30 * SCALE,
    left: 0,
    width: 38 * SCALE,
    backgroundColor: 'rgba(255, 245, 204, 0.11)',
  },
  clocheFloatLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  sparkleTopCenter: {
    position: 'absolute',
    top: 14 * SCALE,
    left: '56%',
  },
  sparkleBottomStage: {
    position: 'absolute',
    bottom: 22 * SCALE,
    right: 22 * SCALE,
  },
  leftContentCol: {
    position: 'absolute',
    left: 16 * SCALE,
    top: 16 * SCALE,
    bottom: 14 * SCALE,
    width: '54%',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  eyebrowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4 * SCALE,
    backgroundColor: '#F5C451',
    paddingHorizontal: 9 * SCALE,
    paddingVertical: 3.5 * SCALE,
    borderRadius: 12 * SCALE,
  },
  eyebrowText: {
    color: '#000000',
    fontSize: 9.5 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  headlineStack: {
    marginTop: 4 * SCALE,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subtitleText: {
    color: '#D4D4D8',
    fontSize: 11.5 * SCALE,
    fontFamily: 'Urbanist-Medium',
    fontWeight: '500',
    lineHeight: 15 * SCALE,
    marginTop: 2 * SCALE,
  },
  ctaOuter: {
    height: 33 * SCALE,
    marginTop: 6 * SCALE,
    position: 'relative',
  },
  ctaLip: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 29 * SCALE,
    borderRadius: 10 * SCALE,
    backgroundColor: '#8A5C0C',
  },
  ctaFace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6 * SCALE,
    height: 29 * SCALE,
    paddingHorizontal: 14 * SCALE,
    borderRadius: 10 * SCALE,
    backgroundColor: '#14110A',
    borderWidth: 1.3,
    borderColor: '#DEA430',
  },
  ctaText: {
    color: '#F5C451',
    fontSize: 11 * SCALE,
    fontFamily: 'Urbanist-ExtraBold',
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  floatingPizza: {
    position: 'absolute',
    top: -10 * SCALE,
    resizeMode: 'contain',
    zIndex: 5,
  },
  floatingBurger: {
    position: 'absolute',
    right: -12 * SCALE,
    bottom: -10 * SCALE,
    resizeMode: 'contain',
    zIndex: 5,
  },
});
