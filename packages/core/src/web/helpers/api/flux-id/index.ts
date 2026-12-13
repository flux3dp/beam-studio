export { recordMachines, submitRating } from './activity';
export {
  axiosFluxId,
  externalLinkFBSignIn,
  externalLinkGoogleSignIn,
  externalLinkMemberDashboard,
  FLUXID_HOST,
  fluxIDChannel,
  fluxIDEvents,
  getCurrentUser,
  getDefaultHeader,
  getInfo,
  getRedirectUri,
  type ResponseWithError,
  signIn,
  signInWithFBToken,
  signInWithGoogleCode,
  signOut,
} from './base';
export { getNPIconByID, getNPIconsByTerm } from './nounProject';

import { getPreference, grantFlux101Credits, setPreference } from './activity';
import { init } from './base';

// A desktop tab may receive a cloud file before its startup account lookup has finished.
let initialization = Promise.resolve();

export const waitForInitialization = () => initialization;

export default {
  getPreference,
  grantFlux101Credits,
  init: () => {
    initialization = init();

    return initialization;
  },
  setPreference,
};
