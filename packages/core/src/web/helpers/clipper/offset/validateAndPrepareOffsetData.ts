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

          elementsToOffset.push(path!);
        },
      )
      .when(isBitmap, async (element) => {
        const { command: subCommand, rect } = generateImageRect(element as SVGImageElement);
        const { path } = convertSvgToPath(rect!, { parentCmd: subCommand });

        if (subCommand) {
          command.addSubCommand(subCommand);
        }

        elementsToOffset.push(path!);
      })
      .with({ tagName: 'text' }, async (element) => {
        const { path } = await convertTextToPath(element, { parentCmd: command });

        elementsToOffset.push(path!);
      })
      .otherwise(() => {
        elementsToOffset.push(element);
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

          elementsToOffset.push(path!);
        })
        .otherwise((element) => {
          elementsToOffset.push(element);
        });
    }
  }

  if (command) {
    command.doUnapply();
  }

  return { elementsToOffset, isValid: true };
}
