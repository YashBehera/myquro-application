import React from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, {
  Defs,
  LinearGradient as SvgLinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { SCREEN_WIDTH } from '../utils/responsive';

export const TOP_GOLD_STATUS_COLOR = '#B88212';

interface TopGoldBackdropProps {
  height: number;
  scrollY: Animated.Value;
  idPrefix: string;
}

/**
 * Full-bleed Royal Gold backdrop rendered behind Top Header, Mode Tiles,
 * and Search Bar so scrolling slides it away seamlessly into #000000.
 */
export const TopGoldBackdrop: React.FC<TopGoldBackdropProps> = ({
  height,
  scrollY,
  idPrefix,
}) => {
  const bgId = `${idPrefix}_topGoldBg`;
  const glowId = `${idPrefix}_topGoldGlow`;

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height,
        zIndex: 0,
        transform: [
          {
            translateY: scrollY.interpolate({
              inputRange: [0, 800],
              outputRange: [0, -800],
              extrapolateLeft: 'clamp',
            }),
          },
        ],
      }}
    >
      <Svg width={SCREEN_WIDTH} height={height}>
        <Defs>
          <SvgLinearGradient id={bgId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#B88212" />
            <Stop offset="26%" stopColor="#96660B" />
            <Stop offset="56%" stopColor="#613F05" />
            <Stop offset="84%" stopColor="#291A02" />
            <Stop offset="100%" stopColor="#000000" />
          </SvgLinearGradient>
          <RadialGradient id={glowId} cx="50%" cy="24%" rx="64%" ry="40%">
            <Stop offset="0%" stopColor="#FFE699" stopOpacity="0.34" />
            <Stop offset="55%" stopColor="#DEA430" stopOpacity="0.12" />
            <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={SCREEN_WIDTH} height={height} fill={`url(#${bgId})`} />
        <Rect x="0" y="0" width={SCREEN_WIDTH} height={height} fill={`url(#${glowId})`} />
      </Svg>
    </Animated.View>
  );
};

interface CategoryTileGradientProps {
  active?: boolean;
  gradId: string;
}

/**
 * Top-to-bottom linear fill inside Food / Instamart / Dineout arch tiles
 * that fades cleanly to 0 opacity at the bottom into the header backdrop.
 */
export const CategoryTileGradient: React.FC<CategoryTileGradientProps> = ({
  active = false,
  gradId,
}) => {
  const stops = active
    ? [
        { offset: '0%', color: '#FFE9A3', opacity: '0.42' },
        { offset: '48%', color: '#F5C242', opacity: '0.18' },
        { offset: '100%', color: '#B88212', opacity: '0' },
      ]
    : [
        { offset: '0%', color: '#3B2504', opacity: '0.34' },
        { offset: '54%', color: '#3B2504', opacity: '0.14' },
        { offset: '100%', color: '#3B2504', opacity: '0' },
      ];

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <SvgLinearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            {stops.map((s) => (
              <Stop
                key={s.offset}
                offset={s.offset}
                stopColor={s.color}
                stopOpacity={s.opacity}
              />
            ))}
          </SvgLinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradId})`} />
      </Svg>
    </View>
  );
};
