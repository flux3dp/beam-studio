import network from '@core/implementations/network';

const checkRpiIp = async (): Promise<null | string> => {
  try {
    const addresses = await network.dnsLookUpAll('raspberrypi.local');

    for (let i = 0; i < addresses.length; i += 1) {
      if (addresses[i].family === 4) {
        return addresses[i].address;
      }
    }
  } catch (e) {
    const message = e instanceof Error ? e.toString() : typeof e === 'string' ? e : 'Unknown error';

    if (message.includes('ENOTFOUND')) {
      console.log('DNS server not found raspberrypi.local');
    } else {
      console.log(`Error when dns looking up raspberrypi:\n${message}`);
    }
  }

  return null;
};

export default checkRpiIp;
