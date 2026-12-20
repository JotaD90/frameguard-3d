// Copy this pattern into an existing Three.js project. No Three.js import is required by FrameGuard.
import {FrameGuard,reportMarkdown} from '../src/index.js';
export function attachFrameGuard(renderer,{scenario='fixed-camera-route',settings='1080p-high',build='baseline',warmupFrames=60}={}){
  const guard=new FrameGuard({renderer,scenario,settings,build,warmupFrames}).start();
  const onVisibility=()=>guard.resetClock();document.addEventListener('visibilitychange',onVisibility);
  const onLoss=()=>guard.markContextLost();
  renderer.domElement.addEventListener('webglcontextlost',onLoss);
  return {
    // Call once after renderer.render() or the final post-processing pass. If using
    // renderer.info.autoReset=false, reset before the first pass of each frame.
    frame(timestamp){guard.frame(timestamp);},
    finish(){document.removeEventListener('visibilitychange',onVisibility);renderer.domElement.removeEventListener('webglcontextlost',onLoss);const report=guard.stop();return {report,markdown:reportMarkdown(report)};}
  };
}
