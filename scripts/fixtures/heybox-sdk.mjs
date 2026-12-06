// A contract fixture for the public methods consumed by this app. Only the isolated test
// server aliases the SDK to this module. Production builds use the official Host gate.
const fixture = () => window.heyboxFixture;
export function on(name, handler) {
  window.addEventListener('fixture-' + name, handler);
  return () => window.removeEventListener('fixture-' + name, handler);
}
export default {
  getHandshakeState: () => ({ status: 'ready' }),
  onHandshakeStateChange(fn) { fn({ status: 'ready' }); return () => {}; },
  viewport: {
    async setNavigationBarStyle() {},
    async getWindowInfo() {
      return { windowWidth: innerWidth, windowHeight: innerHeight, statusBarHeight: 64,
        safeArea: { top: 64, bottom: innerHeight - 20, left: 0, right: innerWidth } };
    },
  },
  storage: {
    async getStorage() {
      const f = fixture();
      await new Promise(resolve => { f.finishRead = resolve; });
      return { data: f.saved };
    },
    async setStorage({ data }) { fixture().saved = data; fixture().writes++; },
  },
  share: {
    getExtra: () => ({ code: fixture().code }),
    async showShareMenu() {},
    async screenshotElement(options) {
      const f = fixture();
      if (f.rejectCapture) throw new Error('Simulated Host rejection');
      f.capture = options;
      await new Promise(resolve => { f.finishCapture = resolve; });
    },
  },
  device: { async setClipboard() {} },
};
