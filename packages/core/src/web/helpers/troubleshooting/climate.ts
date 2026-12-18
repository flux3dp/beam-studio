import type { GuideContent, Model } from './content';
import { complete, support } from './content';

const settings = 'Machine → Hardware Settings';

function outcome(code: number) {
  return `
  result["Is #${code} showing now?<br/>Look at the machine panel, even if the original alert is still open in Beam Studio. You don’t need to run a job."]
  result -->|No warning on the panel| ok
  result -->|Still showing| help
  result -->|Another warning or unsure| help
  ${complete}${support}`;
}

function cooling(bm: boolean, hot: boolean): GuideContent {
  const min = bm ? '1.5' : '3';
  const next = hot ? 'fans' : 'result';
  const tank = hot ? '01H2VY6MNXTV4QYN6GY9WZ5ZZW' : 'h_01HXE129QE23XCZYJKQGJD9RQ6';
  const test = 'h_01H10SZZW2CF32H5HF77F34PNX';
  const values = ['Flow (L/min)', 'Panel water temperature (°C)'];
  const waterGuide = bm ? 14128368849935 : 11217964150671;
  const circulation = { caption: 'How to spot water circulating in the tank', id: bm ? '4CZfKV_GciY' : 'ks8zfavy47k' };
  const media: GuideContent['media'] = {
    flow: [{ caption: 'Opening Flow Speed Test', id: '10976900968079' }],
    inspect: [{ caption: 'Example of water leaking from the pump', id: bm ? '14267554407311' : '10976861962767' }],
    level: [{ caption: 'The dashed pink line marks 80% full', id: bm ? '14267554406671' : '10976861961871' }],
    protection: [{ caption: 'Disconnect the power cord', id: bm ? '16522288091535' : '16521990503311' }, circulation],
    pump: [circulation],
  };
  const sections: GuideContent['sections'] = {
    access: tank,
    finalFlow: test,
    flow: test,
    inspect: tank,
    level: tank,
    retest: test,
  };
  const readings: GuideContent['readings'] = { finalFlow: values, flow: values, retest: values };

  media.quality = [
    { caption: 'Where to check the water for cloudiness or sediment', id: bm ? '14267538201999' : '10976900967183' },
  ];
  media.refill = [{ caption: 'Where to add distilled or pure water', id: bm ? '14267538201743' : '16521715070351' }];
  media.dirty = media.refill;
  media.retest = media.flow;
  media.finalFlow = media.flow;
  media.access = bm
    ? [{ caption: 'Removing the beamo II rear cover', id: 'moEO92eL_BM' }]
    : [{ caption: 'Four screws on the rear pump cover', id: '10976900964879' }];
  media.hose = [{ caption: 'Example of a kinked coolant hose', id: bm ? '14267538203663' : '10976900970127' }];

  if (hot) {
    sections.cool = bm ? 'h_01K9EGW2R290BEX08H675WJMXS' : 'h_01HX8FAH6DV411DRWVN8RDHQPM';
    sections.fans = '01H2VZX5VXW0Z40361NRYGAM08';
    sections.compare = '01H2YYDMVDYT9C1QVE6T3RTH0C';
    readings.cool = ['Water limit (°C)', 'Water at warning (°C)'];
    readings.suspect = ['Room (°C)', 'Panel after cooling (°C)'];
    readings.compare = ['Room (°C)', 'Panel after cooling (°C)'];
    media.cool = [{ caption: 'Where to read the water temperature limit', id: '10975560524815' }];

    if (!bm) media.fans = [{ caption: 'Beambox II cooling fan test', id: '2QGIYz55GxI' }];
  } else {
    sections.quality = 'h_01H10RXVT9TN1QWABS4PTSQYWJ';
    sections.hose = 'h_01H118JCA7XB0KZSVQYWNYGC19';
    sections.protection = bm ? 'h_01KVCKTHF09Y2X5ZXWX2MVC8QF' : 'h_01KVCJH3V7KY24PWN29HMN2NDC';
    sections.pump = 'h_01H11EK6JDHVHQNGNAJCWNG7AF';
  }

  return {
    articles: { dirty: waterGuide, refill: waterGuide },
    media,
    readings,
    sections,
    source: `flowchart TD
  ${
    hot
      ? `cool["Check the water temperature<br/>Let the machine cool and check that the vents are clear. Read the actual water temperature on the panel. Leave the limit in ${settings} unchanged, even if it’s below 34°C."]
  cool -->|Water temperature is back to normal| result
  cool -->|Water stays hot after cooling| access
  cool -->|Reading seems wrong or is missing| suspect
  cool -->|Unsure| suspect
  suspect["Check existing temperature readings<br/>Keep the covers closed. If the machine has already cooled in a room below 27°C, compare the panel and room temperatures. Do not restart it just to get a reading."]
  suspect -->|Water at most 27°C and close to room| access
  suspect -->|Large difference after cooling| help
  suspect -->|Room too warm or still cooling| warm
  suspect -->|Missing or unclear| help`
      : `observe["Check for signs of a leak<br/>Look around the machine for water without opening any covers. If you’ve already checked the tank, use the results from this warning."]
  observe -->|Dry outside, tank needs checking or maintenance| access
  observe -->|No leaks, water clear and tank at least 80% full| flow
  observe -->|Water or damp spots visible| leak
  observe -->|Cannot check safely| help`
  }
  access["Check the water tank<br/>Powering off may end a paused job. Let the machine cool. Before opening the cover, switch off and unplug. Follow the article to open only the ${bm ? 'rear metal cover with a Torx screwdriver' : 'rear pump cover beside the fan'}. Keep clear of wiring and the laser tube."]
  access -->|Pump visible and machine unplugged| inspect
  access -->|Cannot access safely| help
  inspect["Is there a leak?<br/>With power disconnected, look for water outside the tank, around the pump and along visible hoses. Leave the machine unplugged if wet or uncertain."]
  inspect -->|Leak or damp area| leak
  inspect -->|Dry| level
  inspect -->|Cannot tell| help
  leak["Water around the machine<br/>If it’s safe, switch off and unplug. Keep clear of wet areas. Do not refill or restore power. Tell FLUX Support where you saw water."]
  level["Where is the water surface?<br/>Compare the water in the tank with the 80% line in the photo. Keep power disconnected."]
  level -->|At least 80%| quality
  level -->|Below 80%| refill
  level -->|Cannot see the level| help
  refill["Fill the tank to 80%<br/>Unplug before each fill. Use distilled or pure water. Close the cap, dry any spills and refit the covers before running the pump.<br/>Does the level hold at 80%?"]
  refill -->|Stable at 80% or more and dry| quality
  refill -->|Cloudy or dirty water| dirty
  refill -->|Leak or falling level| leak
  refill -->|Unable to fill or verify| help
  quality["Is the coolant clear?<br/>Keep the machine unplugged while inspecting the tank. Look for sediment or cloudy water."]
  quality -->|Clear and dry outside| flow
  quality -->|Cloudy or dirty| dirty
  quality -->|Unsure| help
  dirty["Change the cooling water<br/>Switch off and unplug. Replace the dirty water without moving the laser tube. Refill to 80% with distilled or pure water.<br/>Is the water clear and the level stable?"]
  dirty -->|Changed, clear, at least 80% and dry outside| flow
  dirty -->|Leak or falling level| leak
  dirty -->|Still dirty or cannot change safely| help
  flow["Measure coolant flow<br/>Make sure the machine is dry, the cap is closed and all covers are secure before powering on. With the machine idle, open ${settings} → Flow Speed Test. Wait for the final reading in L/min."]
  flow -->|At least ${min} L/min| ${next}
  flow -->|Above 0 but below ${min} L/min| hose
  flow -->|Exactly 0 L/min| hose
  flow -->|Missing or invalid value| help
  hose["Check for a restriction<br/>${hot ? 'Flow is low. Continue with these #900 checks. ' : ''}Switch off and unplug. Check visible hoses near the pump, radiator and tube ends. Gently straighten an accessible kink only if nothing needs disconnecting or moving. Never move the laser tube."]
  hose -->|No visible kink| pump
  hose -->|Straightened a kink| retest
  hose -->|Kink remains or route unclear| help
  hose -->|Leak| leak
  retest["Recheck flow after straightening<br/>Refit all covers. When dry, restore power and repeat ${settings} → Flow Speed Test once."]
  retest -->|At least ${min} L/min| ${next}
  retest -->|Above 0 but below ${min} L/min| pump
  retest -->|Exactly 0 L/min| pump
  retest -->|Missing or invalid| help
  pump["Check water circulation<br/>With the machine dry and covers secured, restore power and select Control → Pump. Watch from outside, then stop the pump. Do not touch the pump.<br/>Did the water move?"]
  pump -->|Water moves| finalFlow
  pump -->|No movement| protection
  pump -->|Cannot see movement safely| help
  protection["Reset pump protection<br/>Switch off and unplug the power cord for at least one minute. Secure the covers, reconnect power and restart. Select Control → Pump. Watch from outside, then stop the pump.<br/>Did the water start moving?"]
  protection -->|Water now moves| finalFlow
  protection -->|Still no movement| help
  protection -->|Cannot tell| help
  finalFlow["Compare pump movement with the reading<br/>Run ${settings} → Flow Speed Test once after confirming circulation. If flow remains low, keep the laser stopped."]
  finalFlow -->|At least ${min} L/min| ${next}
  finalFlow -->|Above 0 but below ${min} L/min| help
  finalFlow -->|Exactly 0 L/min| help
  finalFlow -->|Missing or invalid| help
  ${
    hot
      ? `fans["Are ${bm ? 'both fans' : 'all three fans'} spinning?<br/>${bm ? 'Skip the internal checks in article Step 3. If you cannot see both fans from outside, choose Cannot check safely. Otherwise enable Control → Pump.' : 'Use the fan test in the video. Look below the screen from outside.'} Keep covers secured and hands clear. Stop the test after observing."]
  fans -->|All spinning| compare
  fans -->|Some stopped| help
  fans -->|None spinning| help
  fans -->|Cannot check safely| help
  compare["Compare water and room temperatures<br/>Switch off and let the machine cool in a room below 27°C. Restore power with covers secured. Compare the panel water temperature with the room. No test cut is needed."]
  compare -->|Water at most 27°C and close to room| result
  compare -->|Room at least 27°C or still cooling| warm
  compare -->|Large difference after cooling| help
  compare -->|Missing or unsure| help
  warm["Allow more cooling time<br/>Keep the machine off. Cool the room below 27°C before comparing again. If temperatures do not settle close together at 27°C or less, send both readings to FLUX Support."]`
      : ''
  }
  ${outcome(hot ? 902 : 900)}`,
  };
}

function air(model: Model): GuideContent {
  const bm = model === 'fbm2';
  const rf = model === 'fhx2rf';
  const step = '01HYWEE9DBEAVRAJHQBDVY7273';
  const sections: GuideContent['sections'] = {
    filter: step,
    nozzle: bm ? 'h_01KAAN38QVRM6GW57J20A2ATZG' : 'h_01JHPPHA2PDAAMXJD5AM3AEBSZ',
    speed: step,
  };
  const media: GuideContent['media'] = {
    filter: [
      {
        caption: 'White air pump filter below the side panel',
        id: bm ? '14366204633743' : rf ? '15632616687247' : '12650152509327',
      },
    ],
    speed: [{ caption: 'Example only. Use the range on your panel.', id: bm ? '14366229894799' : '10928677181071' }],
  };
  const readings: GuideContent['readings'] = { speed: ['Panel Min', 'Panel Max', 'Airflow reading'] };

  media.checkFilter = media.filter;
  sections.checkFilter = step;

  if (rf) {
    sections.valve = step;
    media.valve = [
      { caption: 'The handle points left.', choice: 'Open', id: '15632596026511' },
      { caption: 'The handle points away from you.', choice: 'Still closed', id: '15632616688527' },
    ];
  } else {
    media.nozzle = [{ caption: 'Checking air at the nozzle', id: bm ? 'oMbKwoglMvU' : 'cB2-dhmp2ds' }];
  }

  if (bm) {
    readings.response = ['Previous blocked reading', 'Previous released reading'];
  } else {
    sections.moving = '01HYWH6MSHYNHJYX042W0N9PC6';
    readings.moving = ['Lowest reading', 'Highest reading'];
    readings.repeat = ['Lowest after correction', 'Highest after correction'];

    if (!rf) media.hose = [{ caption: 'Bent black air hose at the nozzle', id: '10920567857295' }];
  }

  return {
    media,
    readings,
    sections,
    source: `flowchart TD
  checkFilter["Has the air pump filter been replaced since this warning?<br/>Check the white filter on the side of the machine from outside. Leave it in place for now. If you’ve already fitted a new one, continue with the airflow checks."]
  checkFilter -->|New filter already fitted| ${rf ? 'valve' : 'speed'}
  checkFilter -->|Not replaced or unsure| filter
  checkFilter -->|Cannot identify the filter| help
  filter["Replace the air pump filter<br/>Powering off may end a paused job. Switch off and unplug before replacing the white filter on the side of the machine."]
  filter -->|Replaced| ${rf ? 'valve' : 'speed'}
  filter -->|Not replaced| pending
  filter -->|Cannot identify the filter| help
  pending["Fit a new filter before testing<br/>Ask FLUX Support for a replacement if needed. Check airflow with the new filter before continuing the job."]
  ${
    rf
      ? `valve["Is the air valve open?<br/>Compare the black lever with the two photos. Before adjusting it, switch off and unplug. Only move the lever if you can reach it without removing guards."]
  valve -->|Open| speed
  valve -->|Still closed| help
  valve -->|Cannot identify or reach it| help`
      : ''
  }
  speed["Read the air sensor<br/>Secure all covers and restore power. Open ${settings} → Air Flow Speed Test. ${bm ? 'Watch for at least one minute.' : 'Read Min and Max.'} Check whether live airflow stays between the panel’s Min and Max. Stop the test after reading the values."]
  speed -->|Within range throughout| result
  speed -->|Below range| nozzle
  speed -->|Above range| nozzle
  speed -->|Moves in and out of range| nozzle
  speed -->|Missing reading or limits| help
  nozzle["Is air coming from the nozzle?<br/>${bm ? 'Use Air Flow Speed Test only.' : rf ? 'Use Action → Air Pump only.' : 'Use Control (Maintain) → Air Pump only.'} Wait for motion to stop. Check for air with paper below the nozzle, keeping hands clear. Never press Pulse. Stop the pump after checking."]
  nozzle -->|Strong, steady air| ${bm ? 'response' : 'moving'}
  nozzle -->|Weak or intermittent air| hose
  nozzle -->|No air| hose
  nozzle -->|Cannot check safely| help
  ${
    bm
      ? `response["Do you already have a nozzle test result?<br/>Use only previous readings from the article’s blocked and released test. Do not obstruct the nozzle now. Compare both readings with the displayed range."]
  response -->|High when blocked, normal on release| result
  response -->|Normal or high when blocked, then low| help
  response -->|Low throughout| version
  response -->|Only the low reading after release is known| hose
  version["Was the firmware updated?<br/>Use the version history you already have. Do not repeat the blocked-nozzle test. If firmware is uncertain, ask FLUX Support to check the version along with your airflow readings."]
  version -->|Already updated| hose
  version -->|Outdated or unsure| help
  response -->|High after release| hose
  response -->|Other or no previous result| hose`
      : `moving["Compare different head positions<br/>Use Air Flow Speed Test with the pump on. Check readings ${rf ? 'at all four corners' : 'across the work area'} using the machine controls only. Keep clear of motion. Note where readings change and stop the test."]
  moving -->|Always within Min and Max| result
  moving -->|Always below Min| hose
  moving -->|Always high or alternates normal and high| hose
  moving -->|Other pattern or cannot move safely| help`
  }
  hose["Inspect the air hose<br/>Switch off and unplug. Look for damage, loose fittings or kinks at the nozzle and along the visible hose route. Leave internal fittings and wiring to FLUX Support."]
  hose -->|Visible kink| bend
  hose -->|Damaged or loose| help
  hose -->|No visible issue| help
  hose -->|Cannot see the hose| help
  bend["Can the kink be removed safely?<br/>With power disconnected, gently straighten only an accessible section without tools. Never cut, pull or detach the hose. Take a photo if the bend remains."]
  bend -->|Straightened| repeat
  bend -->|Still bent or inaccessible| help
  repeat["Check airflow after straightening<br/>Refit all covers and restore power. Repeat Air Flow Speed Test ${bm ? 'for one minute' : 'across the work area using machine controls'} and stop the test. Compare readings with your panel range."]
  repeat -->|Within range throughout| confirm
  repeat -->|Low| help
  repeat -->|High or fluctuating outside range| help
  repeat -->|Unable to verify| help
  confirm["Check air at the nozzle again<br/>With the head stationary, use only ${bm ? 'Air Flow Speed Test' : rf ? 'Action → Air Pump' : 'Control → Air Pump'}. Check the paper below the nozzle. Never press Pulse. Stop the test."]
  confirm -->|Strong and steady| result
  confirm -->|Weak or absent| help
  confirm -->|Cannot check safely| help
  ${outcome(913)}`,
  };
}

function fire(model: Model): GuideContent {
  const bm = model === 'fbm2';
  const first = bm ? 'F1' : 'F2';
  const limit = bm ? 3 : 4;
  const fields = bm ? 'F1 and the count in parentheses beside F3' : 'the counts in parentheses beside F2 and F3';
  const light = 'h_01JKAQ9E0F15XT59FY8GTVN9Q4';
  const sections: GuideContent['sections'] =
    model === 'fhx2rf'
      ? { light }
      : {
          count: 'h_01JKAQ9SF1QMQDD7J6V6P9272N',
          light,
          low: 'h_01JKAQ87S7708NZBVR2BTH66YR',
          shade: 'h_01JKAQCDYV32KZGN6C3VXTHZJQ',
        };

  return {
    media: {
      count: [
        {
          caption: bm ? 'Example · F1 is 0. F3 shows (1). Total 1.' : 'Example · F2 shows (3). F3 shows (0). Total 3.',
          focus: 'sensor',
          id: bm ? '14354056166415' : '11892415388431',
        },
      ],
      shade: [
        { caption: 'Temporary opaque lid cover for the idle test only', id: bm ? '14354056169615' : '11892415389967' },
      ],
    },
    readings: {
      count: [first + ' count', 'F3 count'],
      lighting: [first + ' uncovered', 'F3 uncovered'],
      shade: [first + ' covered', 'F3 covered'],
    },
    sections,
    source: `flowchart TD
  safety["What do you see inside the machine?<br/>From a safe distance, look through the closed lid for flames, burning material or heavy smoke. Wait until you can confirm it’s safe before continuing."]
  safety -->|No signs of burning or heavy smoke| light
  safety -->|Flames, burning material or heavy smoke| emergency
  safety -->|I can’t see clearly| uncertain
  uncertain["Wait until you can see clearly<br/>Keep a safe distance. Leave the lid closed and don’t resume or run tests. If you see flames or heavy smoke, move to safety and follow your fire safety procedure."]
  emergency["Move to safety<br/>If safe to do so, switch off the machine and disconnect power immediately. Follow your fire safety procedure. Do not resume or run tests."]
  light["Check the lighting<br/>Sunlight or a bright lamp can trigger the sensor. Close the curtains or redirect the light. Keep fire detection on and check the machine panel."]
  light -->|No warning and detection is on| clear
  light -->|#912 remains or keeps coming back| count
  light -->|I can’t confirm it’s safe| uncertain
  light -->|Flames, burning material or heavy smoke| emergency
  count["Add the triggered sensor counts<br/>With the machine idle, open ${settings} → Fire Sensor Test. ${bm ? 'Add F1 to the number in parentheses beside F3.' : 'Add only the numbers in parentheses beside F2 and F3.'} Ignore the other readings."]
  count -->|0 to ${limit - 1}| low
  count -->|${limit} or more| shade
  count -->|Missing or unreadable| help
  count -->|Flames, burning material or heavy smoke| emergency
  low["Check the current warning<br/>Keep fire detection on in ${settings} → Fire Detect Switch. Check the panel without running a job or changing sensitivity."]
  low -->|Warning cleared| verify
  low -->|#912 is still showing| shade
  low -->|Cannot confirm the setting| help
  low -->|Flames, burning material or heavy smoke| emergency
  shade["Does blocking room light change the counts?<br/>Keep detection on. With no job running, temporarily cover the acrylic lid with opaque material. In Fire Sensor Test, read ${fields}. Remove the cover immediately after reading, even if unclear."]
  shade -->|Both zero| lighting
  shade -->|At least one still triggered| help
  shade -->|Cannot read both| help
  shade -->|Flames, burning material or heavy smoke| emergency
  lighting["Check again with the lid uncovered<br/>Room light may have triggered the sensors. Remove the test cover and reduce nearby lighting. Keep detection on. With the machine idle, recheck ${fields}."]
  lighting -->|Both zero uncovered| verify
  lighting -->|Still triggered or unclear| help
  lighting -->|Flames, burning material or heavy smoke| emergency
  verify["Is the machine safe and #912 gone?<br/>Confirm the temporary cover is removed, fire detection is on and there is no sign of burning. Check the panel without running a job."]
  verify -->|All confirmed, warning gone| clear
  verify -->|Warning remains or settings unclear| help
  verify -->|I can’t confirm it’s safe| uncertain
  verify -->|Flames, burning material or heavy smoke| emergency
  clear["The sensor warning has cleared<br/>Keep fire detection on and stay with the machine. Only choose Resume if the job is still paused and safe to continue. If #912 returns, check the material again and note the lighting for FLUX Support."]
  ${support}`,
  };
}

export function climate(model: Model, code: number): GuideContent {
  if (code === 912) return fire(model);

  if (code === 913) return air(model);

  if (model !== 'fhx2rf' && (code === 900 || code === 902)) return cooling(model === 'fbm2', code === 902);

  throw new Error('Unsupported climate guide');
}
