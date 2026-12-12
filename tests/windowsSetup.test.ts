import { afterEach, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { useSetupStore } from '@/stores/setup';
import Setup from '@/views/Setup.vue';

vi.mock('@/utils/api', () => ({
  ApiService: { getSerialPorts: vi.fn(async () => ({ success: true, data: [] })) },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('advertises network first, hides GPIO and requires an explicit Windows COM port', async () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const store = useSetupStore();
  vi.spyOn(store, 'fetchRadioPresets').mockResolvedValue(undefined);
  const hardware = [
    { key: 'modem_tcp', config: { connection_type: 'network' } },
    { key: 'modem_usb', config: { connection_type: 'usb', serial_port_format: 'COM' } },
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ json: async () => ({ hardware }) })),
  );
  store.currentStep = 3;
  const wrapper = mount(Setup, {
    global: {
      plugins: [pinia],
      stubs: { ThemeToggle: true, RestartModal: true, TxPowerNoticeModal: true },
    },
  });
  try {
    await flushPromises();
    expect(wrapper.text()).not.toMatch(/GPIO|CH341|SPI/);
    expect(store.selectedHardwareConnection).toBe('network');
    expect(wrapper.text().indexOf('Network')).toBeLessThan(wrapper.text().indexOf('USB'));
    store.selectedHardwareConnection = 'usb';
    store.selectedHardware = store.hardwareOptions[1]!;
    store.currentStep = 4;
    await flushPromises();
    expect(wrapper.html()).not.toContain('/dev/');
    expect(wrapper.text()).toContain('Enter COM port manually');
    expect(store.usbPort).toBe('');
    expect(store.canGoNext).toBe(false);
    await wrapper.get('input[type="checkbox"]').setValue(true);
    const input = wrapper.get('input[placeholder="COM3"]');
    await input.setValue('COM0');
    expect(store.canGoNext).toBe(false);
    await input.setValue('COM128');
    expect(store.canGoNext).toBe(true);
    store.currentStep = 6;
    await flushPromises();
    expect(wrapper.get('input[type="password"]').attributes('minlength')).toBe('8');
    store.reset();
    expect(store.usbPort).toBe('');
    expect(store.selectedHardwareConnection).toBe('network');
  } finally {
    wrapper.unmount();
  }
});

it('requires the eight characters enforced by the setup API', () => {
  setActivePinia(createPinia());
  const store = useSetupStore();
  store.currentStep = 6;
  store.adminPassword = store.confirmPassword = '1234567';
  expect(store.canGoNext).toBe(false);
  store.adminPassword = store.confirmPassword = '12345678';
  expect(store.canGoNext).toBe(true);
});
