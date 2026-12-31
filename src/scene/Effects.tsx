import { EffectComposer, Bloom, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { graphicsTier } from '../lib/device';
import { useFlight } from '../flight/useFlight';
import { useViewSettings } from './viewSettings';

/**
 * Cinematic grade. Bloom carries the Sun and the city lights, AgX tone mapping
 * preserves clean white solar highlights without ACES hue skew, SMAA cleans the
 * limbs and orbit lines that hardware antialiasing is turned off for, and the
 * vignette pulls focus to the centre.
 *
 * `@react-three/postprocessing`'s EffectComposer resets `gl.toneMapping` to
 * `NoToneMapping` while mounted, so `<ToneMapping />` inside the composer is
 * mandatory for HDR highlights to roll off physically instead of clamping.
 */
export function Effects() {
  const light = useViewSettings((s) => s.theme === 'light');
  const scientific = useViewSettings((s) => s.mode === 'scientific');
  const renderQuality = useViewSettings((s) => s.renderQuality);
  const focusedSun = useFlight((s) => s.target === 'sun');
  const bloomIntensity = focusedSun ? (scientific ? 1.1 : 1.25) : scientific ? 0.62 : 0.85;
  const useSmaa = graphicsTier === 'high' || renderQuality !== 'auto';
  return (
    <EffectComposer enableNormalPass={false} multisampling={0}>
      <Bloom intensity={bloomIntensity} luminanceThreshold={focusedSun ? 0.85 : 0.92} luminanceSmoothing={0.35} mipmapBlur />
      {/* The vignette pulls focus on the dark field; over the light theme the
          same darkening only greys the corners, so it is dropped there. */}
      {light ? <></> : <Vignette eskil={false} offset={0.28} darkness={0.62} />}
      <ToneMapping mode={ToneMappingMode.AGX} />
      {useSmaa ? <SMAA /> : <></>}
    </EffectComposer>
  );
}
