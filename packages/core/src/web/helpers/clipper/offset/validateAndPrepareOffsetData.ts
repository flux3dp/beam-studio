import { match, P } from 'ts-pattern';

import { isBitmap, isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { BatchCommand } from '@core/app/svgedit/history/history';
import selectionManager from '@core/app/svgedit/selection';
import {
  convertSvgToPath,
  convertTextToPath,
  convertUseToPath,
  generateImageRect,
} from '@core/helpers/path/convertToPath';
import type { IBatchCommand } from '@core/interfaces/IHistory';

interface ValidationResult {
  elementsToOffset?: SVGElement[];
  errorType?: 'multiple_elements_not_supported' | 'no_elements';
  isValid: boolean;
  /** Original source of each prepared path, including temporary bitmap and text conversions. */
  sources?: SVGElement[];
}

export async function validateAndPrepareOffsetData(currentElems: SVGElement[] | undefined): Promise<ValidationResult> {
  const originalElements = [...(currentElems || selectionManager.getSelectedElements(true))];
  let command: IBatchCommand | undefined = new BatchCommand('validateAndPrepareOffsetData');

  if (originalElements.length === 0) {
    console.log('No elements selected or provided for offset.');

    return { errorType: 'no_elements', isValid: false };
  }

  const elementsToOffset: SVGElement[] = [];
  const groups: SVGElement[] = [];
  const sources: SVGElement[] = [];
  const prepare = (source: SVGElement, path: SVGElement = source) => {
    sources.push(source);
    elementsToOffset.push(path);
  };

  for await (const element of originalElements) {
    await match(element)
      .with({ children: { length: P.not(0) }, tagName: 'g' }, (elem) => {
        groups.push(elem);
      })
      .when(
        (elem) => elem.tagName === 'use' && !isBitmapUse(elem),
        async (element) => {
          const { command: subCommand, path } = await convertUseToPath({ element });

          if (subCommand) {
            command.addSubCommand(subCommand);
          }

          prepare(element, path!);
        },
      )
      .when(isBitmap, async (element) => {
        const { command: subCommand, rect } = generateImageRect(element as SVGImageElement);
        const { path } = convertSvgToPath(rect!, { parentCmd: subCommand });

        if (subCommand) {
          command.addSubCommand(subCommand);
        }

        prepare(element, path!);
      })
      .with({ tagName: 'text' }, async (element) => {
        const { path } = await convertTextToPath(element, { parentCmd: command });

        prepare(element, path!);
      })
      .otherwise(() => {
        prepare(element);
      });
  }

  while (groups.length) {
    const group = groups.pop();

    if (!group) continue;

    for await (const element of group.children) {
      await match(element as SVGElement)
        .with({ tagName: 'g' }, (element) => {
          groups.push(element);
        })
        .with({ tagName: 'text' }, async (element) => {
          const { path } = await convertTextToPath(element, { parentCmd: command });

          prepare(element, path!);
        })
        .otherwise((element) => {
          prepare(element);
        });
    }
  }

  if (command) {
    command.doUnapply();
  }

  return { elementsToOffset, isValid: true, sources };
}
