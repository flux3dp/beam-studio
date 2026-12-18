import type { GuideContent, Model } from './content';
import { complete, support } from './content';

const doorIcons = [{ caption: 'Door icon in the top bar', focus: 'topBar' as const, id: '10977418999439' }];

const inspectMagnet = `
  pause["Can you check the magnet mounts now?<br/>Note the Open reading. Inspection requires switching off and unplugging, which ends a paused job. You can keep the job paused and ask FLUX Support for help."]
  pause -->|I can inspect now| inspect
  pause -->|Get help without inspecting| paused
  paused["The icon still reads Open<br/>Do not resume while the panel reads Open. Copy your checks for FLUX Support. Mention which cuts are already complete."]
`;

function coverResult(code: number, part: string) {
  const history =
    code === 920
      ? 'Use the original job history. Skip the article’s Step 9 test run and any reset.'
      : 'Use the affected job. Do not start another one.';

  return `
  unreadable["When did #${code} happen?<br/>The icon is unreadable. Use what you already saw. Do not restart a job to check."]
  unreadable -->|Once during work with the ${part} shut| help
  unreadable -->|Repeatedly during work with the ${part} shut| help
  unreadable -->|Other timing or unsure| help
  timing["Is #${code} still on the machine screen?<br/>The icon reads Closed now. Check the live panel, even if Beam Studio still shows the earlier alert."]
  timing -->|Still showing| active
  timing -->|Cleared| past
  timing -->|Different error or unsure| help
  active["Did #${code} interrupt work with the ${part} shut?<br/>${history} Include the current warning in your report."]
  active -->|Yes, while shut| both
  active -->|No| conflict
  active -->|Cannot tell| conflict
  past["When did #${code} appear?<br/>${history}"]
  past -->|Only while the ${part} was open${code === 920 ? ' or loose' : ''}| ok
  past -->|During work with the ${part} securely shut| intermittent
  past -->|Another time or unsure| help
  both["#${code} interrupted work and remains active<br/>Keep the job paused while the warning is active. Tell FLUX Support the ${part} was shut during the interruption and the panel now shows both Closed and #${code}. Include a panel photo if safe."]
  conflict["Closed icon with an active warning<br/>Keep the job paused while the warning is active. Send FLUX Support the Closed reading and the current #${code} message. Include a panel photo if possible."]
  intermittent["#${code} during work<br/>Before resuming, tell FLUX Support when the job stopped with the ${part} shut. Mention that the warning cleared and the icon now reads Closed. Include any existing recording."]
  unstable["The ${part} signal is unstable<br/>Do not resume while the icon is unstable. Tell FLUX Support that it switches while the ${part} stays closed. Include a short recording if safe."]
  ${complete}
  ${support}`;
}

function door(model: Model): GuideContent {
  const bm = model === 'fbm2';
  const rf = model === 'fhx2rf';
  const section = rf ? 'h_01KFFHYGNC9PYVNJRES4WHMPQK' : 'h_01H2D0KSSG842M00CKF8DKP51M';

  return {
    media: bm
      ? { status: doorIcons }
      : {
          inspect: [
            { caption: 'Two magnet mounts along the lid edge', id: '10977418995599' },
            { caption: 'A seated door magnet', id: '10977390960655' },
          ],
          status: doorIcons,
        },
    sections: bm
      ? { firmware: 'h_01HXE26V2RQC4NYMB7EC6GQW7Q', status: '01JA7KTSMYGA3CD6799EBB25YC' }
      : {
          inspect: rf ? section : 'h_01HXE26V2RW80DW9KB1G568GRF',
          status: section,
        },
    source: `flowchart TD
  secure["Does the lid close fully?<br/>Wait for motion to stop. Look along the lid edge from outside. If nothing is in the way, gently close the lid. Do not force it or press on a sensor."]
  secure -->|Fully closed| status
  secure -->|Blocked, damaged or will not stay shut| help
  status["What does the door icon show?<br/>With the lid still shut, check the top bar on the machine. Stay clear of motion. Do not fire a pulse."]
  status -->|Open| ${bm ? 'firmware' : 'pause'}
  status -->|Closed| timing
  status -->|Switches between Open and Closed| unstable
  status -->|Cannot read it| unreadable
  ${
    bm
      ? `
  firmware["Has the firmware been updated?<br/>The panel still reads Open. If you know the firmware version, include it in your report. Do not update during a paused job."]
  firmware -->|Already updated to a stable version| inspect
  firmware -->|Not updated| inspect
  firmware -->|I don’t know| inspect
  inspect["Does the lid sit evenly?<br/>With the lid closed, look at both edges from outside. Do not open the rear cover or touch the sensors."]
  inspect -->|One side is raised or uneven| gap
  inspect -->|Both sides sit flush| signal
  inspect -->|Cannot tell| help
  gap["Show the lid position to FLUX Support<br/>Do not resume with the lid uneven. Send a photo of both edges and identify the raised side. Ask for a door alignment check."]`
      : `
  ${inspectMagnet}
  inspect["Are both door magnets in place?<br/>End the job, switch off and unplug. Lift the lid and look at the two mounts along the edge. Leave the magnets in place."]
  inspect -->|Both seated firmly| signal
  inspect -->|A magnet is loose or detached| mount
  inspect -->|A magnet is missing| mount
  inspect -->|Cannot check safely| help
  mount["Leave the machine unplugged<br/>Send FLUX Support a photo of both mounts. Keep any fallen magnet away from the sensors. Ask for help restoring the original mount."]`
  }
  signal["The closed lid read Open<br/>${bm ? 'Do not resume while the panel reads Open.' : 'Leave power disconnected.'} Tell FLUX Support the earlier icon reading and send a photo of ${bm ? 'the lid edges' : 'both seated magnets'}. Ask for a door sensor check."]
  ${coverResult(901, 'lid')}`,
  };
}

function backCover(rf: boolean): GuideContent {
  const history = rf ? '01JA7KTSMYGA3CD6799EBB25YC' : 'bb2-920-step-9-run-task';

  return {
    media: {
      inspect: [
        { caption: 'Back cover magnet location', id: rf ? '15632238229135' : '10986194069775' },
        { caption: 'Magnet seated in its mount', id: rf ? '15632218002575' : '10986194070287' },
      ],
      secure: [
        { caption: 'Back cover above the vents', id: rf ? '15632238222351' : '10986194065551' },
        { caption: 'Retaining screw at the lower edge', id: rf ? '15632238223631' : '10986194066063' },
      ],
      status: [
        {
          caption: 'Match the icon even if #920 is still on screen.',
          focus: 'topBar' as const,
          id: rf ? '15632217997967' : '10986178369935',
        },
      ],
    },
    sections: {
      active: history,
      fasten: '01HC1HGXQKFPYT2CZEQ3K101J8',
      inspect: 'h_01HXE26V2RW80DW9KB1G568GRF',
      past: history,
      secure: '01HC1HGXQKFPYT2CZEQ3K101J8',
      status: 'h_01HXE26V2RQC4NYMB7EC6GQW7Q',
    },
    source: `flowchart TD
  secure["Is the back cover secured?<br/>Look above the rear vents from outside. Check whether the back cover sits flush and the screw is in place. Leave the cover and screw untouched for now."]
  secure -->|Closed and screwed in place| status
  secure -->|Open, loose or damaged| fasten
  fasten["Can you secure the back cover?<br/>If the cover is damaged or you need to keep a job paused, leave it untouched and ask for help. Otherwise, end the job, switch off and unplug before closing the cover and tightening the screw."]
  fasten -->|Closed and screwed in place| status
  fasten -->|Leave it untouched and get help| help
  status["What does the back cover icon show?<br/>Check the top bar. Power on only with all covers secured. If idle, open ${rf ? 'Action' : 'Control'} and stay clear until homing stops. Do not run a task."]
  status -->|Open| pause
  status -->|Closed| timing
  status -->|Switches between Open and Closed| unstable
  status -->|Cannot read it| unreadable
  ${inspectMagnet}
  inspect["Is the back cover magnet secure?<br/>End the job, switch off and unplug. If safe, open the back cover and check its inner edge. Keep clear of the tube and wiring."]
  inspect -->|Magnet firmly seated| sensor
  inspect -->|Loose or detached| magnet
  inspect -->|Missing| magnet
  inspect -->|Cannot inspect safely| help
  sensor["The secured cover read Open<br/>Leave the machine unplugged. Send FLUX Support a photo of the seated magnet and the earlier Open reading. Ask for a back cover sensor check."]
  magnet["Keep power disconnected<br/>Send FLUX Support a photo of the back cover mount. Keep any loose magnet away from the sensors and ask for repair instructions."]
  ${coverResult(920, 'back cover')}`,
  };
}

function bottomCover(model: Model): GuideContent {
  const bm = model === 'fbm2';
  const rf = model === 'fhx2rf';
  const status = [
    {
      caption: 'Bottom cover icon in the top bar',
      focus: 'topBar' as const,
      id: bm ? '14333186297231' : '11899937090447',
    },
  ];

  return {
    media: bm
      ? {
          base: [{ caption: 'Extension base below the machine', id: '14333186300431' }],
          baseDoors: [
            { caption: 'Front cover closed', id: '14333205149711' },
            { caption: 'Rear cover below the exhaust', id: '14333205150863' },
          ],
          baseStatus: status,
          status,
        }
      : {
          secure: [{ caption: 'Bottom plate and fastener positions', id: rf ? '16749799820815' : '11899924370447' }],
          status,
        },
    sections: bm
      ? {
          base: 'h_01KA0MGV8KQR0F9Z3GSRF7FE06',
          baseDoors: 'h_01KA0MGV8KMJBBDFAGAKDYRZGW',
          baseStatus: 'h_01KA0MGV8K0Y8Z3V8C8XVJ4H8M',
          status: 'h_01KA0MGV8K0Y8Z3V8C8XVJ4H8M',
        }
      : {
          secure: rf ? 'h_01HYW79FYKDCQ1W20SKMAA92T0' : '01JKD667QA6APEBWF36BBWYQBK',
          status: rf ? 'h_01HYW79FYKDCQ1W20SKMAA92T0' : '01JKD63JYX4QH44EX7S7MV4FXY',
        },
    source: `flowchart TD
  ${
    bm
      ? `
  base["Is an extension base installed?<br/>Look for an extra compartment below the machine with its own front and rear covers."]
  base -->|Extension base installed| baseDoors
  base -->|No extension base| secure
  base -->|Cannot tell| help
  baseDoors["Can both base covers close securely?<br/>Wait until motion stops. Check the front and rear openings on the extension base. Close both covers gently if the edges are clear."]
  baseDoors -->|Both covers secure| baseStatus
  baseDoors -->|Front cover will not close| help
  baseDoors -->|Rear cover will not close| help
  baseDoors -->|Both blocked or unsure| help
  baseStatus["What does the bottom cover icon show with both covers shut?<br/>Read the middle cover icon on the top bar. If idle, open Control and stay clear until homing finishes. Do not run a task."]
  baseStatus -->|Closed| timing
  baseStatus -->|Open| cable
  baseStatus -->|Switches between Open and Closed| unstable
  baseStatus -->|Cannot read it| unreadable
  cable["Can you see the base cable?<br/>Visual check only. Look from outside for damage to the extension base’s RJ45 cable. Leave both ends connected. Ask FLUX Support to handle the reconnection in Step A5."]
  cable -->|Looks intact| extension
  cable -->|Loose or damaged| extension
  cable -->|Cable out of view| extension`
      : ''
  }
  secure["Is the bottom plate secure?<br/>Look for a gap or loose edge from outside. Do not lift the machine or remove parts.${bm ? '' : ' The photo shows the plate with the work area cleared for reference.'}"]
  secure -->|Plate seated securely| status
  secure -->|Loose, missing or damaged| help
  secure -->|Cannot check safely| help
  status["What does the bottom cover icon show?<br/>Read the middle cover icon on the top bar. If idle, open ${rf ? 'Control or Maintain' : 'Control'} and stay clear until homing finishes. Do not run a task."]
  status -->|Closed| timing
  status -->|Open| ${bm ? 'plate' : 'inspect'}
  status -->|Switches between Open and Closed| unstable
  status -->|Cannot read it| unreadable
  ${
    bm
      ? `
  extension["Request an extension base check<br/>Tell FLUX Support both base covers are secure but the signal reads Open. Include the cable observation and photos of both covers."]`
      : `
  inspect["Were both bottom magnets in place?<br/>Use only an earlier observation or photo of the rear edge of the bottom plate. Leave the plate installed. Do not use extra magnets."]
  inspect -->|Both seated| plate
  inspect -->|Loose or missing magnet| plate
  inspect -->|No earlier view| plate`
  }
  plate["Request a bottom plate check<br/>Tell FLUX Support the secured plate read Open. Include a photo of the plate if available and ask for a magnet and sensor inspection."]
  ${coverResult(903, 'cover')}`,
  };
}

function safetyKey(): GuideContent {
  return {
    media: { key: [{ caption: 'Turn the safety key to the operating position', id: '15753869385103' }] },
    sections: {},
    source: `flowchart TD
  enabled["Is Safety Key enabled?<br/>Under Machine → Hardware Settings, use Next Page to find Safety Key Settings. Keep detection enabled. If off, have the authorized operator enable it and save."]
  enabled -->|Enabled| key
  enabled -->|Cannot confirm or enable| help
  key["Is the safety key fully turned?<br/>With all covers secure, turn the original key gently to its operating position. Do not force the key. Use only the original #929 warning on the panel. Skip the article’s job retry. If it only appeared during a job, choose Cannot verify."]
  key -->|Key turned and #929 cleared| ok
  key -->|Key turned but #929 remains| restart
  key -->|Key missing, stuck or damaged| help
  key -->|Cannot verify the result| help
  restart["Can you restart once?<br/>Ending the job loses Resume. If safe, end the job, restart with covers secured and confirm Safety Key is still enabled. Do not resend the task in Step 2. If the key state cannot be confirmed without running a job, choose Cannot verify."]
  restart -->|Panel confirms key and #929 cleared| ready
  restart -->|Still not detected| service
  restart -->|Cannot verify or restart| help
  ready["You confirmed the key after restart<br/>Keep Safety Key enabled. The previous job ended. Check which cuts are complete before starting anything new. If #929 returns, stop and contact FLUX Support."]
  service["Request a safety key inspection<br/>Leave the casing closed and detection enabled. Send FLUX Support the key position and restart result. Ask for a switch and cable check."]
  ${complete}
  ${support}`,
  };
}

export function enclosures(model: Model, code: number): GuideContent {
  if (code === 901) return door(model);

  if (code === 903) return bottomCover(model);

  if (code === 920 && model !== 'fbm2') return backCover(model === 'fhx2rf');

  if (code === 929 && model === 'fbm2') return safetyKey();

  throw new Error('Unsupported enclosure guide');
}
