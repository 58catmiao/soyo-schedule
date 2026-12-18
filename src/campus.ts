import type { ImageSourcePropType } from 'react-native';
import type { Scene } from './skin';

export interface Campus {
  image: ImageSourcePropType;
  paper: string;
}

function pair(day: ImageSourcePropType, night: ImageSourcePropType, paper: string, ink: string) {
  return { day: { image: day, paper }, night: { image: night, paper: ink } };
}

// 使用静态路径供 Metro 收录。只有当前场景会交给 Image 解码。
const scenes: Record<Scene, { day: Campus; night: Campus }> = {
  spring: pair(
    require('../assets/campus/spring.jpg'), require('../assets/campus/spring-night.jpg'),
    '#FAEFEE', '#131F30',
  ),
  summer: pair(
    require('../assets/campus/summer.jpg'), require('../assets/campus/summer-night.jpg'),
    '#E6F5F4', '#0B2031',
  ),
  autumn: pair(
    require('../assets/campus/autumn.jpg'), require('../assets/campus/autumn-night.jpg'),
    '#FCF1E1', '#171F2D',
  ),
  winter: pair(
    require('../assets/campus/winter.jpg'), require('../assets/campus/winter-night.jpg'),
    '#EAF2FB', '#0D2036',
  ),
  midautumn: pair(
    require('../assets/campus/midautumn.jpg'), require('../assets/campus/midautumn-night.jpg'),
    '#FDF0DF', '#181F34',
  ),
  newyear: pair(
    require('../assets/campus/newyear.jpg'), require('../assets/campus/newyear-night.jpg'),
    '#FCF0EF', '#101D32',
  ),
};

export function campusFor(scene: Scene, dark: boolean): Campus {
  return scenes[scene][dark ? 'night' : 'day'];
}
