export interface HintConfig {
  animated?: boolean;
  height: string;
  left: string;
  top: string;
  width: string;
}

// Coordinates relative to the painted image, independent of its size in the guide.
export const defaultNetworkHint: HintConfig = {
  animated: true,
  height: '37.23%',
  left: '0%',
  top: '62.77%',
  width: '61%',
};

export const adorNetworkHint: HintConfig = {
  animated: true,
  height: '44.48%',
  left: '0%',
  top: '55.52%',
  width: '25%',
};

export const nxNetworkHint: HintConfig = {
  animated: true,
  height: '25.31%',
  left: '4%',
  top: '52.88%',
  width: '45%',
};

export const defaultIpHint: HintConfig = {
  height: '6.1%',
  left: '0%',
  top: '22.58%',
  width: '80%',
};

export const defaultIpWiredHint: HintConfig = {
  height: '6.1%',
  left: '0%',
  top: '37.23%',
  width: '75%',
};

export const adorIpHint: HintConfig = {
  height: '8.89%',
  left: '18%',
  top: '32.01%',
  width: '40%',
};

export const adorIpWiredHint: HintConfig = {
  height: '8.89%',
  left: '18%',
  top: '52.46%',
  width: '40%',
};

export const nxIpHint: HintConfig = {
  height: '5.63%',
  left: '0%',
  top: '18.29%',
  width: '80%',
};
