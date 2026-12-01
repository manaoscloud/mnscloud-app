import { listDisplay, listPayload, parseListValue, validListItem } from './list-field-value';

describe('Structured list values', () => {
  it('loads JSON strings and arrays without mutating or dropping legacy values', () => {
    expect(parseListValue('["192.0.2.1", "::1"]')).toEqual(['192.0.2.1', '::1']);
    const ports = [80, '10000-20000/udp'];
    expect(parseListValue(ports)).toEqual(ports);
    expect(parseListValue(ports)).not.toBe(ports);
    expect(parseListValue(null)).toEqual([]);
    expect(parseListValue('broken')).toEqual(['broken']);
    expect(parseListValue('[{"port":80}]')).toEqual([{ port: 80 }]);
  });
  it('validates IPv4 and IPv6 addresses and CIDR prefix limits', () => {
    for (const value of [
      '192.0.2.1',
      '0.0.0.0/0',
      '192.0.2.0/24',
      '::',
      '::1/128',
      '2001:db8::/32',
      '::ffff:192.0.2.1',
    ]) {
      expect(validListItem(value, 'ip-cidr')).withContext(value).toBeTrue();
    }
    for (const value of [
      '256.0.0.1',
      '01.2.3.4',
      '192.0.2.0/33',
      '::1/129',
      '::1/-1',
      '1::2::3',
      '1:2:3',
      'host',
      '::/1/2',
      '',
    ]) {
      expect(validListItem(value, 'ip-cidr')).withContext(value).toBeFalse();
    }
  });
  it('validates ports, ranges and protocols', () => {
    for (const value of [1, 65535, '443/tcp', '10000-20000/udp', '80-80'])
      expect(validListItem(value, 'port')).toBeTrue();
    for (const value of [0, 65536, 1.5, '2-1', '80/sctp', '-1', '1-65536', 'abc', {}])
      expect(validListItem(value, 'port')).toBeFalse();
  });
  it('requires absolute paths and nonempty text', () => {
    expect(validListItem('/var/log/app.log', 'path')).toBeTrue();
    expect(validListItem('relative/file', 'path')).toBeFalse();
    expect(validListItem('/bad\x00path', 'path')).toBeFalse();
    expect(validListItem('collection/name')).toBeTrue();
    expect(validListItem(' ')).toBeFalse();
  });
  it('sends native arrays and numeric ports, retaining ranges as strings', () => {
    expect(listPayload('["80",443,"10000-20000/udp","53/udp"]', 'port')).toEqual([
      80,
      443,
      '10000-20000/udp',
      '53/udp',
    ]);
    expect(listPayload([' /var/log/app.log '], 'path')).toEqual(['/var/log/app.log']);
    expect(listPayload([])).toEqual([]);
    expect(listDisplay('["192.0.2.1","::1"]')).toBe('192.0.2.1, ::1');
  });
});
