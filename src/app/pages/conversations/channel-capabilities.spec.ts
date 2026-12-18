import {
  attachmentDecision,
  ChannelCapabilities,
  deliveryReceiptState,
} from './channel-capabilities';

const capabilities: ChannelCapabilities = {
  text: true,
  media: true,
  documents: true,
  maxMediaBytes: 16 * 1024 * 1024,
  interactive: true,
  templates: true,
  typing: false,
  deliveryReceipts: true,
  readReceipts: true,
  markRead: false,
  serviceWindowHours: 24,
  customerClose: false,
  surveyNative: false,
  departmentMenu: false,
};

describe('conversation channel capability decisions', () => {
  it('rejects media before upload when the channel does not support it', () => {
    expect(attachmentDecision({ ...capabilities, media: false }, 10)).toEqual({
      allowed: false,
      reason: 'unsupported',
      maxBytes: 16 * 1024 * 1024,
    });
  });

  it('keeps attachments available when capabilities are unknown', () => {
    expect(attachmentDecision(null, 0)).toEqual({ allowed: true });
    expect(attachmentDecision(undefined, 16 * 1024 * 1024)).toEqual({ allowed: true });
    expect(attachmentDecision(undefined, 16 * 1024 * 1024 + 1)).toEqual({
      allowed: false,
      reason: 'too-large',
      maxBytes: 16 * 1024 * 1024,
    });
  });

  it('lets the platform cap lower a channel limit but never raises it', () => {
    expect(
      attachmentDecision({ ...capabilities, maxMediaBytes: null }, 16 * 1024 * 1024 + 1),
    ).toEqual({
      allowed: false,
      reason: 'too-large',
      maxBytes: 16 * 1024 * 1024,
    });
    expect(
      attachmentDecision({ ...capabilities, maxMediaBytes: 8 * 1024 * 1024 }, 8 * 1024 * 1024 + 1),
    ).toEqual({
      allowed: false,
      reason: 'too-large',
      maxBytes: 8 * 1024 * 1024,
    });
  });

  it('rejects files over the channel limit', () => {
    expect(attachmentDecision(capabilities, capabilities.maxMediaBytes! + 1)).toEqual({
      allowed: false,
      reason: 'too-large',
      maxBytes: 16 * 1024 * 1024,
    });
  });

  it('never reports read when only delivered receipts are supported', () => {
    const deliveredOnly = { ...capabilities, readReceipts: false };
    expect(deliveryReceiptState(deliveredOnly, 'read')).toBe('delivered');
    expect(deliveryReceiptState({ ...deliveredOnly, deliveryReceipts: false }, 'read')).toBe(
      'hidden',
    );
  });

  it('keeps the existing receipt display when capabilities are unknown', () => {
    expect(deliveryReceiptState(null, 'delivered')).toBe('delivered');
    expect(deliveryReceiptState(undefined, 'read')).toBe('read');
    expect(deliveryReceiptState(null, 'sent')).toBe('sent');
    expect(deliveryReceiptState(null, 'failed')).toBe('failed');
    expect(deliveryReceiptState(null, '')).toBe('hidden');
  });
});
