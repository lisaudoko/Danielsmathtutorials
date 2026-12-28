// Ackee Prep has its own website at /ackeeprep/, with its pages in public/ackeeprep/.
// The rest of this site only mentions it on the home page.

/** Set to true once the Ackee Prep server is online. */
const online: boolean = false;

export const ackeePrep = {
  name: 'Ackee Prep',
  show: online || import.meta.env.DEV,
};
