import checkIPFormat, { normalizeIpInput } from './check-ip-format';

describe('test checkIPFormat', () => {
  it('should work', () => {
    expect(checkIPFormat('192.168.1.44')).toBeTruthy();
    expect(checkIPFormat('0.0.0.0')).toBeTruthy();
    expect(checkIPFormat('192.168.1.256')).toBeFalsy();
    expect(checkIPFormat('192.168.1.255.12')).toBeFalsy();
    expect(checkIPFormat('192.168.100.1')).toBeTruthy();
  });

  it('should reject invalid formats', () => {
    expect(checkIPFormat('192.168.1')).toBeFalsy();
    expect(checkIPFormat('abc.def.gha.bcd')).toBeFalsy();
    expect(checkIPFormat('1234.567.89.0')).toBeFalsy();
    expect(checkIPFormat('...')).toBeFalsy();
    expect(checkIPFormat('256.256.256.256')).toBeFalsy();
    expect(checkIPFormat('192168011')).toBeFalsy();
  });
});

describe('test normalizeIpInput', () => {
  it('should remove the spaces that come with a copied address', () => {
    expect(normalizeIpInput(' 192.168.1.44 ')).toBe('192.168.1.44');
    expect(normalizeIpInput('192. 168.1.44\n')).toBe('192.168.1.44');
  });

  it('should turn full-width digits and periods into ASCII', () => {
    expect(normalizeIpInput('１９２．１６８．１．４４')).toBe('192.168.1.44');
    expect(normalizeIpInput('192。168。1。44')).toBe('192.168.1.44');
  });

  it('should read commas as periods, for numeric keypads that only offer a comma', () => {
    expect(normalizeIpInput('192,168,1,44')).toBe('192.168.1.44');
    expect(normalizeIpInput('192，168、1,44')).toBe('192.168.1.44');
  });

  it('should leave other characters for the format check to reject', () => {
    expect(normalizeIpInput('192.168.1.x')).toBe('192.168.1.x');
  });
});
