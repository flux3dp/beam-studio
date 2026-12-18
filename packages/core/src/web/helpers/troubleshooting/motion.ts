import type { GuideContent, Model } from './content';
import { complete, support } from './content';

function confirmAlert(code: number, handoff = support) {
  return `
  result["What does the machine show now?<br/>Check the machine panel for #${code} or another warning. No test job is needed."]
  result -->|No warning on the panel| ok
  result -->|#${code} is still showing| help
  result -->|A different warning appeared| help
  result -->|I cannot confirm the result| help
  ${complete}
  ${handoff}`;
}

function homing(model: Model): GuideContent {
  const bm = model === 'fbm2';
  const bb = model === 'fbb2';
  const travel = bm ? 'x0JXYk8OTjk' : bb ? '10920067481487' : '15632946852367';
  const example = !bm && !bb ? 'Beambox II example. ' : '';
  const alignment = bm ? 'gantry and coupler' : 'gantry and pulleys';

  const switches = [
    {
      caption: example + 'Compare the X and Y icons only. Do not touch powered switches.',
      id: bm ? 'YMBxsRjBuqY' : 'xEg1mmIcAFc',
    },
  ];
  const home = bm ? switches : [{ caption: example + 'Laser head returning home', id: 'lPR32GuyNfM' }, ...switches];
  const rails = bm
    ? [
        { caption: 'Side rods (1) for front-to-back movement', id: '14100384261519' },
        { caption: 'Cross rail (2) for left-to-right movement', id: '14100387432591' },
      ]
    : [{ caption: example + 'Side rods (1) and cross rail (2)', id: '11408294892943' }];

  return {
    articles: {
      firmware: bm ? 13258747614095 : bb ? 10928860033423 : 14800666241807,
      // The HEXA RF maintenance page points to the Beambox II tutorial.
      rails: bm ? 13258878868111 : 11407915503247,
    },
    media: {
      damage: rails,
      home,
      rails,
      retry: home,
      switches,
      travel: [{ caption: 'Moving the head by hand with power disconnected', id: travel }],
    },
    sections: {
      axis: bm ? 'h_01K974S61TQ8Y8283VR3CSEJNB' : bb ? 'h_01H1TF75VFV6CTAG4SBHV05D2S' : 'h_01H1NVC4NA4SZQCCMXNP39P9JF',
      rails: 'h_01H1R9RF2A0MW6CCK10RMA1K20',
      switches: bm ? 'h_01K971DWTZ4YTK5W8VH508WG95' : '01HBDA1YCEVET3GENT1SQ7Q3AF',
      travel: 'h_01HXDQT9T557VJ1J1QJZ2QB9BA',
    },
    source: `flowchart TD
  observe["What happened during homing?<br/>Use what you saw through the cover. Do not repeat homing or reach inside. Stop movement immediately if the head grinds or hits anything."]
  observe -->|Grinding, reversed motion or impact| danger
  observe -->|Homing failed or I couldn’t see it| travel
  observe -->|The head homed normally| result
  travel["Move the laser head by hand<br/>Switching off may prevent you from resuming the job. Once it has ended, switch off and unplug before moving the head by hand. Clear loose obstacles. Gently move the head toward each corner. Stop at any resistance. Does it glide smoothly in all four directions?"]
  travel -->|Moves freely| home
  travel -->|Stiff or stuck| rails
  travel -->|Visible damage or rust| damage
  rails["Clean and lubricate the rails<br/>Keep the machine unplugged. Follow the guide to clean and oil both side rods and the cross rail. Gently move the head along each axis 3–5 times. Stop at any resistance.<br/>Does it glide to all four corners?"]
  rails -->|Moves freely now| home
  rails -->|Still stiff or blocked| damage
  damage["Leave the machine unplugged<br/>Send FLUX Support close-ups of the cross rail and both side rails. Note where movement stops. Do not force the head or start homing."]
  home["Watch one homing attempt<br/>Remove tools, close the covers and restore power. Keep hands clear and home once. Watch the X and Y icons close at each limit and reopen on release. Stop for grinding, reversed motion or impact. Never fire the laser.<br/>How did the head move?"]
  home -->|Returns home normally| result
  home -->|Grinding, reversed motion or impact| danger
  home -->|Stops early or does not move| firmware
  home -->|Misses a limit or fails to stop| danger
  home -->|I could not see the movement| help
  firmware["Check the firmware version<br/>Note the installed version. With the job ended, use the firmware guide if a stable update is available. Skip factory reset. A current version does not rule out a firmware fault. Ask support before reinstalling."]
  firmware -->|Updated successfully| retry
  firmware -->|Current version, not reinstalled| switches
  firmware -->|Reinstalled but still fails| switches
  firmware -->|Update failed or unavailable| help
  retry["Check homing after the update<br/>Keep clear of the machine with covers closed. Watch the head and the X and Y icons during one homing cycle. Stop immediately for abnormal movement or noise."]
  retry -->|Homed normally| result
  retry -->|Still stops early or stays still| switches
  retry -->|Grinding, wrong direction or missed stop| danger
  switches["Which axis responded?<br/>Use what you already saw or recorded. X runs left to right and Y runs front to back. Each limit icon should close at its end and reopen on release. Do not reach into a powered machine or repeat the test to fill in missing details."]
  switches -->|X did not respond at its end| help
  switches -->|Y did not respond at its end| help
  switches -->|Neither responded at the ends| help
  switches -->|Only responds by hand, based on an earlier check| help
  switches -->|Both responded| axis
  switches -->|Did not reach the ends or icons unseen| axis
  axis["Inspect the ${alignment}<br/>Switch off and unplug. Look across the machine. Is the cross rail parallel to the front edge? Check for visible looseness without removing covers or adjusting parts. Include a photo and any earlier ${bm ? 'switch' : 'autofocus'} results in your report."]
  axis -->|Crooked or loose| help
  axis -->|Looks parallel and secure| help
  axis -->|Cannot see clearly| help
  danger["Stop movement and disconnect power<br/>Leave the machine off. Tell FLUX Support which direction the head moved and where it stopped. Share any existing video with sound. Do not recreate a collision."]
  ${confirmAlert(904)}`,
  };
}

function head(): GuideContent {
  const paper = [{ caption: 'Paper entering and leaving the Z sensor with the head stationary', id: '-Oj4aQHuPPQ' }];
  const upper = [{ caption: 'Z icon and automatic stop at the upper limit', id: 'koNynV1CTmc' }];

  return {
    articles: { update: 13258747614095, updateUp: 13258747614095 },
    media: {
      home: [{ caption: 'Laser head returning to its starting height', id: 'vUKQhUXhuWU' }],
      raised: upper,
      retest: paper,
      sensor: paper,
      up: upper,
    },
    sections: {
      down: 'h_01KADPB7EED1P6X8Q1KEH00SKZ',
      home: 'h_01KADP9P3Z9D89ADDYRSAWFA6T',
      raised: 'h_01KADPAKQTF6KH2NMB5D1ZC47K',
      retest: 'h_01KADPB42VYFEGG976VB6QRMRY',
      sensor: 'h_01KADPB7EED1P6X8Q1KEH00SKZ',
      up: 'h_01KADPAQFCPE2F3N42FCNZTRS1',
      update: 'h_01KADPB42VYFEGG976VB6QRMRY',
      updateUp: 'h_01KADPAKQTF6KH2NMB5D1ZC47K',
    },
    source: `flowchart TD
  observe["What happened during Z homing?<br/>On beamo II, the head moves up and down. Use what you already saw. Do not repeat homing. Stop movement immediately if the head grinds or hits anything."]
  observe -->|Grinding or collision| stop
  observe -->|Homing failed or I couldn’t see it| down
  observe -->|The head homed normally| result
  down["Can the laser head move down?<br/>Once the job has ended, check through the closed cover that the path is clear. Keep hands clear and use Down in Control. Stop at once if it grinds or hits anything. Never fire the laser."]
  down -->|Head lowers| sensor
  down -->|No downward motion| update
  down -->|Grinding or collision| stop
  sensor["Does the Z icon change?<br/>Wait for all motion to stop. Locate the Z icon in Control. Only if the sensor is safely accessible as shown, slide a small piece of paper into the sensor and remove it. Do not press any movement controls during this check."]
  sensor -->|Changes both ways| up
  sensor -->|Stays OPEN| update
  sensor -->|Stays CLOSED| update
  sensor -->|Cannot safely check| help
  update["Check for a stable firmware update<br/>Remove the paper and close the cover. Follow the firmware guide to install the latest stable version. Do not repeat a completed update."]
  update -->|Updated successfully| retest
  update -->|Already updated or cannot update| help
  retest["Check Down and the Z icon after updating<br/>Keep clear and use Down once. Stop for abnormal movement. If it lowers, wait until stationary before repeating the paper check. Remove the paper before any movement."]
  retest -->|Head lowers and icon changes both ways| raised
  retest -->|Still cannot lower| help
  retest -->|Stays OPEN| help
  retest -->|Stays CLOSED| help
  retest -->|Abnormal motion or noise| stop
  up["Does the head stop automatically?<br/>Remove the paper, close the cover and keep clear. Watch the Z icon and the head while using Up. The icon should close and the head should stop at the top. Stop immediately if it keeps pushing or grinds."]
  up -->|Icon closes and head stops| home
  up -->|No upward motion| updateUp
  up -->|Reaches the top without stopping| stop
  up -->|Unusual noise or collision at any point| stop
  up -->|Stops but icon does not close| help
  up -->|I could not see both| help
  updateUp["Check firmware before trying Up again<br/>Follow the firmware guide to install the latest stable version. Do not repeat a completed update."]
  updateUp -->|Updated successfully| raised
  updateUp -->|Already updated or unable to update| help
  raised["Watch the upper limit after updating<br/>Remove any paper. Close the cover and keep hands clear. Watch the Z icon as you use Up once. Stop immediately if the head pushes past the top or grinds."]
  raised -->|Icon closes and head stops| home
  raised -->|No upward motion| help
  raised -->|Reaches the top without stopping| stop
  raised -->|Unusual noise or collision at any point| stop
  raised -->|Stops but icon does not close| help
  raised -->|I could not see both| help
  home["Does Z homing finish?<br/>With the cover closed and hands clear, run Z homing once from Control. Watch the full movement and note the final message. Stop immediately for noise or overtravel."]
  home -->|Homing completes| result
  home -->|Homing fails| help
  home -->|Unusual noise or overtravel| stop
  stop["Stop and unplug the machine<br/>Leave the head in place. Tell FLUX Support whether it moved, whether it stopped by itself and what the Z icon showed. Do not repeat the movement."]
  ${confirmAlert(910)}`,
  };
}

function platform(model: Model, code: number): GuideContent {
  const bb = model === 'fbb2';
  const probe = [
    { caption: 'Only the probe on the right overlaps the material', id: bb ? '11793260565391' : '15632756343311' },
  ];
  const setup = [
    {
      caption: 'The lowered probe extends below the nozzle over a flat surface',
      id: bb ? '11793236020367' : '15632756344079',
    },
  ];
  const example = bb ? '' : 'Beambox II example. ';
  const autofocus = [{ caption: example + 'Autofocus on the material', id: 'Uk5Z1ut6cS8' }];
  const travel = [{ caption: 'HEXA example. Platform travel and the Z limit icons', id: 'EzCxjBOrtRo' }];
  const reason = code === 916 ? 'Z homing failed' : 'Autofocus failed';

  return {
    articleCode: 910,
    articles: {
      distance: bb ? 10936964687375 : 14808869280783,
      firmware: bb ? 10928860033423 : 14800666241807,
      original: bb ? 10936964687375 : 14808869280783,
      screws: 11407915503247,
    },
    media: {
      contact: [{ caption: example + 'Nozzle touching first during failed focus', id: 'UGXs0fJTwUw' }],
      final: autofocus,
      limits: travel,
      motion: travel,
      original: autofocus,
      probe,
      retest: probe,
      screws: [{ caption: example + 'Four platform lead screws (3), one at each corner', id: '11408294893711' }],
      setup,
      travel,
    },
    readings: { distance: ['Nozzle gap (mm)'] },
    sections: {
      clean: '01J9QPEW544BSQ7Z0PKSHYGAHB',
      contact: 'h_01JDKK6DZBZJ1H4T3JSBB7VX3B',
      final: '01K6F5G3J7K9JWVTTRK0DR6GWV',
      firmware: '01J9QMKA5CCTZPE43G1NFRAKM1',
      limits: '01HYMDDEP3VCXFT12EAREWQ99B',
      probe: 'h_01H192AMDGF58R85GHAKWKYAWH',
      retest: 'h_01H192AMDGF58R85GHAKWKYAWH',
      screws: '01J9NPPX3W4CG66WNKNSMWVHZW',
      setup: '01JJ8QYRC8TDGRRJTQ5R01W2D8',
      travel: '01HYMDDEP3VCXFT12EAREWQ99B',
    },
    source: `flowchart TD
  start["What happened during homing or focus?<br/>${code === 910 ? 'The platform moves up and down to focus.' : `${reason}. FLUX uses the #910 platform checks for #${code}. Keep #${code} in your report.`} Use what you already saw. Only test after the job ends. Do not fire the laser or rerun a job. If the platform scraped against a stop or hit the head, leave it off."]
  start -->|Focus completed but the gap is wrong| distance
  start -->|Focus completed but I don’t know the target gap| distance
  start -->|Homing or focus failed| surface
  start -->|Platform did not move| firmware
  start -->|Grinding or collision| stop
  surface["Can the probe reach the workpiece?<br/>Switch off and unplug. Check that the honeycomb sits flat and the original material is level, stable and wide enough for the probe. If needed, reposition it without stacking or forcing it flat."]
  surface -->|Flat and within reach| probe
  surface -->|Too small, uneven or unstable| material
  material["Avoid a missed contact<br/>Keep the machine off. Ask FLUX Support about holding or focusing this workpiece safely. Include its dimensions and a side view showing the probe, material and honeycomb."]
  probe["Test just the probe<br/>With power disconnected, place a flat sample on the honeycomb so only the probe overlaps its edge. Keep the nozzle clear as shown. Close the cover, restore power and press AF once. Watch the probe and platform from outside. Stop immediately for grinding or missed contact."]
  probe -->|Probe touches and autofocus finishes| setup
  probe -->|Focus fails without a collision| firmware
  probe -->|Grinding or missed contact| stop
  firmware["Check the firmware version<br/>Keep covers closed. Follow the firmware guide to install the latest stable version. Do not repeat a completed update."]
  firmware -->|Updated successfully| retest
  firmware -->|Already current| limits
  firmware -->|Update failed| help
  retest["Check probe-only focus after the update<br/>Switch off and unplug. Place a stable flat sample under just the probe with the nozzle beyond the edge. Close the cover and power on. Stand clear and press AF once. Stop for missed contact or grinding."]
  retest -->|Probe touches and focus completes| setup
  retest -->|Still fails without a collision| limits
  retest -->|Grinding or missed contact| stop
  limits["What did the Z limit icons show?<br/>Use your earlier observations from the maintenance screen. Each icon should change when the platform reaches its limit. Leave the honeycomb installed. Leave manual switch and cable checks to service staff. Which icons changed?"]
  limits -->|One or both failed at a limit| help
  limits -->|Both changed| travel
  limits -->|I have not seen both limits| travel
  travel["Check platform movement<br/>Switch off and unplug to remove the sample. Close the cover and restore power. Watch both limit icons as you use Down then Up with hands clear. Stop immediately for grinding, missed stops or risk of contact. Use an existing observation if already checked."]
  travel -->|Both directions and both limits work| clean
  travel -->|Only moves one way| clean
  travel -->|Does not move| screws
  travel -->|Grinding or missed stop| stop
  travel -->|Limits unclear| help
  screws["Inspect the four lead screws<br/>Switch off and unplug. Check the four corner screws for damage or blockage. Only if dry, clear and undamaged, wipe them with a paper towel and brush the supplied oil onto the threads. Do not force the platform, open panels or disconnect cables. Are all four clear and lubricated?"]
  screws -->|Lubricated and clear| motion
  screws -->|Damaged or blocked| help
  screws -->|Already lubricated or uncertain| help
  setup["Check the probe, nozzle and original material<br/>Switch off and unplug. Confirm the probe hangs fully down below the securely seated nozzle. Put the original workpiece back flat on the honeycomb. The probe must reach it first."]
  setup -->|Probe lower, nozzle secure and workpiece flat| original
  setup -->|Probe or nozzle position is wrong| help
  setup -->|Workpiece cannot sit flat or misses the probe| material
  original["Does autofocus work on the original piece?<br/>Close the cover and restore power. Watch which part touches first as you press AF once. Stop immediately if the nozzle touches or the platform grinds. Switch off and unplug before checking the gap. Use the focus distance article above for your lens and mode."]
  original -->|Nozzle touched first, even if AF finished| stop
  original -->|Probe first, focus completed and gap is correct| panel
  original -->|Probe first, focus completed but gap is wrong| distance
  original -->|Focus failed| contact
  original -->|Grinding or impact| stop
  original -->|Cannot verify the gap| distance
  contact["Which part touched first?<br/>Compare the earlier attempt with the nozzle-first example. Do not repeat the movement."]
  contact -->|Nozzle first| stop
  contact -->|Probe first but focus failed| clean
  contact -->|Could not see contact| help
  clean["Clean the probe tip once<br/>Switch off and unplug. Remove the material. Wipe the probe tip with an alcohol-dampened cotton swab. Let it dry completely. Do not dismantle the probe."]
  clean -->|Clean and dry| motion
  clean -->|Already tried or probe damaged| help
  motion["Can the platform now move both ways?<br/>Clear the bed, close the cover and restore power. Keep hands clear. Check Down and Up once and watch both limit indicators. Stop immediately for grinding or a missed stop."]
  motion -->|Both directions and limits normal| final
  motion -->|Only one direction| help
  motion -->|No motion| help
  motion -->|Grinding or missed stop| stop
  motion -->|Cannot verify limits| help
  final["Verify focus on the original workpiece<br/>Switch off and unplug. Check the probe extends below the secured nozzle and the original piece sits flat within reach. Only then close the cover and power on. Watch one AF attempt. Stop if the nozzle touches or the platform grinds. Switch off and unplug before checking the gap against your focus setting."]
  final -->|Focus completes with correct gap| panel
  final -->|Focus completes but gap is wrong| distance
  final -->|Probe touched but focus failed| help
  final -->|Nozzle first or grinding| stop
  final -->|Cannot safely test or verify| help
  distance["Check the focus distance setting<br/>Open the focus distance article above for your lens and mode. ${bb ? 'The default Close Focus setup with the lens at TOP uses a 4 mm gap. Other setups may differ.' : 'Check the intended gap for your installed lens and focus mode.'} Switch off and unplug before checking clearance on the original workpiece. Never force a gauge into the gap or change optics here."]
  distance -->|Wrong focus mode selected and corrected| verify
  distance -->|Gap matches the current mode without changes| panel
  distance -->|Gap still wrong for the selected mode| help
  distance -->|Lens or target gap unknown| help
  verify["Verify the corrected mode on the original piece<br/>With power off and unplugged, confirm the original material is flat and within probe reach. Remove any gauge, close the cover and restore power. Watch one AF cycle. Stop for nozzle contact or grinding. Switch off and unplug before checking the gap."]
  verify -->|Focus completes and gap is correct| panel
  verify -->|Gap still wrong| help
  verify -->|Probe touched but focus failed| help
  verify -->|Nozzle first or grinding| stop
  verify -->|Cannot verify| help
  panel["Check the panel again<br/>Remove the gauge and close covers before restoring power. Check the current warning without running a job."]
  panel -->|Panel available| result
  panel -->|Unable to check| help
  stop["Stop and disconnect power<br/>Leave the platform in place. Tell FLUX Support which part touched first, how the platform moved and which limit indicators changed. Include any existing video. Do not recreate the fault."]
  ${confirmAlert(code)}`,
  };
}

function redLight(): GuideContent {
  const surface = '01JJ5W0EQFXT27403XW8WW3DXR';
  const optics = '01JJ5YKJZ3QGBV6S23JZWR2QPA';
  const camera = '01JJ6DQ1K0E6BW0K8PYV3GMWK7';
  const cleanup =
    'If you changed Red Light Always On, restore it when safe. If you used paper, switch off and unplug before removing it.';
  const handoff = `help["Get help from FLUX Support<br/>${cleanup} Keep engraving stopped. Send your results and any photos to FLUX Support."]`;

  return {
    articles: { clean: 14811399439631 },
    media: {
      camera: [{ caption: 'Camera button below the motion controls', id: '15581284239247' }],
      preview: [{ caption: 'Example of an open camera preview', id: '15581284239631' }],
      spot: [
        { caption: 'A bright center with a full oval around it.', choice: 'Complete and bright', id: '15581293586959' },
        { caption: 'A dim dot or a broken outline.', choice: 'Weak or incomplete', id: '15581284238095' },
      ],
    },
    sections: {
      camera,
      clean: optics,
      measure: surface,
      preview: camera,
      retry: camera,
      setting: optics,
      spot: optics,
      surface,
    },
    source: `flowchart TD
  surface["What surface is being measured?<br/>Clear, shiny or translucent surfaces can hide the red points from the camera. Wait until the machine is idle before testing. Use height measurement only. Never press Laser Pulse or start engraving."]
  surface -->|Clear, reflective or translucent| paper
  surface -->|Opaque and matte| measure
  paper["Give the camera a matte surface<br/>Switch off and unplug. For measurement only, lay dark matte paper flush on the original surface. It must follow the shape without lifting or shifting. Keep it out of moving parts."]
  paper -->|Paper fits securely| measure
  paper -->|Cannot cover the shape safely| help
  measure["Measure with less glare<br/>Dim strong room lights without covering the viewing window. With covers closed and power on, measure the original workpiece once. Check that the entire height map appears."]
  measure -->|Full measurement completed| remove
  measure -->|#922 or incomplete map| spot
  measure -->|Different error| help
  spot["Compare the red point<br/>Switch off and unplug before placing flat black paper under the head. Close the cover and restore power. Observe the red mark on the paper through the window. Never look into the source. Look for a bright center and a complete oval glow."]
  spot -->|Complete and bright| camera
  spot -->|Weak or incomplete| clean
  spot -->|No point visible| setting
  spot -->|Cannot tell| help
  setting["Is Red Light Always On enabled?<br/>On the panel open Machine → Hardware Settings → Red Light Always On. Note the original setting. Enable it if needed, keeping covers closed. Check the paper again."]
  setting -->|Complete bright point now visible| camera
  setting -->|Weak or broken point| clean
  setting -->|Still no point| absent
  setting -->|Cannot find the setting| help
  absent["Leave the rear cover closed<br/>Send FLUX Support any photos of the setting and black paper. ${cleanup}"]
  clean["Check for dirty optics<br/>Switch off and unplug. Follow only the routine cleaning instructions in the lens guide. Leave optical alignment and pulse tests to FLUX Support. Refit covers and restore power. Check the red mark on black paper again."]
  clean -->|Spot now complete and bright| camera
  clean -->|Still poor or absent| help
  clean -->|Cannot safely clean| help
  camera["Can you open Camera?<br/>Open Machine → Actions → Camera. If your panel shows the motion buttons under Control, tap Camera below them."]
  camera -->|Camera page opened| preview
  camera -->|I cannot find Camera| menu
  camera -->|Camera button does not respond| menu
  menu["Save a photo of the menu<br/>Send FLUX Support the panel layout and firmware version. The feed is untested. ${cleanup}"]
  preview["Is a live image visible?<br/>Look for an image of the work area in the preview. Keep hands outside and covers closed."]
  preview -->|Live image visible| retry
  preview -->|Blank or frozen preview| feed
  preview -->|Cannot tell| help
  feed["Save the camera screen<br/>Send FLUX Support a photo of the open preview and describe the red point. ${cleanup}"]
  retry["Check the original measurement<br/>Close Preview and restore any changed red light setting. Switch off and unplug to remove the test sheet. Put back the original workpiece with any needed matte covering. Close covers, power on and measure height once under reduced glare."]
  retry -->|Complete height map| remove
  retry -->|#922 or incomplete map| help
  retry -->|Different warning| help
  remove["Check the workpiece position<br/>${cleanup} Keep the workpiece in place. If power is off, close the covers and restore power. Confirm the height map matches the workpiece position."]
  remove -->|Original measurement and position confirmed| result
  remove -->|I cannot safely remove the paper| help
  remove -->|Position changed or measurement uncertain| help
  ${confirmAlert(922, handoff)}`,
  };
}

export function motion(model: Model, code: number): GuideContent {
  if (code === 904) return homing(model);

  if (code === 922) return redLight();

  return model === 'fbm2' ? head() : platform(model, code);
}
