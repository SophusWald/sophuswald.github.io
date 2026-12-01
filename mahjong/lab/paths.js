/* Where the lab keeps things. Raw self-play data is large, so it lives outside the (Dropbox) project folder;
 * set MJ_LAB_DATA to put it elsewhere. Small trained models stay in lab/data next to the code. */
const path = require('path');
const os = require('os');
module.exports = {
  RAW: process.env.MJ_LAB_DATA || path.join(os.homedir(), 'mahjong-lab-data'),
  MODELS: path.join(__dirname, 'data'),
};
