// 只打 ARM 的 so（arm64-v8a + armeabi-v7a）。
//
// 真机全是 ARM，x86 / x86_64 两个模拟器架构的 so 在 1.12.5 的 APK 里占了
// 36.3 MB（全包 78.6 MB）。expo prebuild 每次都会把 gradle.properties 的
// reactNativeArchitectures 写回四个架构，所以在这里把它钉住。
const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'reactNativeArchitectures';
const VALUE = 'arm64-v8a,armeabi-v7a';

module.exports = function withArmOnlyAbis(config) {
  return withGradleProperties(config, (cfg) => {
    const rest = (cfg.modResults ?? []).filter(
      (item) => !(item.type === 'property' && item.key === KEY)
    );
    cfg.modResults = [...rest, { type: 'property', key: KEY, value: VALUE }];
    return cfg;
  });
};
