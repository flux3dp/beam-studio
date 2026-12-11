import React from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import english from '@core/app/lang/en';
import { commit } from '@core/app/svgedit/warp/commit';
import { bake, prepareScene, renderImages } from '@core/app/svgedit/warp/scene';

import ShapeTransform from '.';

jest.mock('@core/helpers/useI18n', () => () => english);
jest.mock('@core/app/svgedit/history/undoManager', () => ({getRevision:()=>0}));
jest.mock('@core/app/svgedit/warp/commit', () => ({commit:jest.fn()}));
jest.mock('@core/app/svgedit/warp/scene', () => ({prepareScene:jest.fn(),bake:jest.fn(),renderImages:jest.fn()}));

const elem = document.createElementNS('http://www.w3.org/2000/svg','path');
const t = english.beambox.right_panel.object_panel.shape_transform!;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(prepareScene).mockResolvedValue({ box:{x:0,y:0,width:100,height:60}, selected:elem, templates:[elem], roots:[elem],
    leaves:[{element:elem,segments:[{kind:'move',end:{x:0,y:0},acceleration:0,speed:0},{kind:'draw',end:{x:1,y:1},acceleration:0,speed:2,at:(t)=>({x:t,y:t})}]}] });
  jest.mocked(renderImages).mockResolvedValue(new Map());
});

test.each([[t.warp,4],[t.deform,16]] as const)('%s keyboard handles preview, Enter applies once',async(label,count)=>{
  render(<ShapeTransform elem={elem}/>);
  fireEvent.click(screen.getByRole('button',{name:t.title}));
  const radio = await screen.findByRole('radio',{name:label});
  await waitFor(()=>expect(radio).toBeEnabled());
  fireEvent.click(radio);
  const handles = screen.getAllByRole('button',{name:/Control point/});

  expect(handles).toHaveLength(count);
  const apply = screen.getByRole('button',{name:'Apply'});
  expect(apply).toBeDisabled();
  const path = handles[0].closest('svg')!.querySelector('path')!;
  const original = path.getAttribute('d');
  fireEvent.keyDown(handles[0],{key:'ArrowRight'});
  expect(path.getAttribute('d')).not.toBe(original);
  expect(apply).toBeEnabled();
  fireEvent.keyDown(handles[0],{key:'Enter'});
  await waitFor(()=>expect(commit).toHaveBeenCalledTimes(1));
  expect(bake).toHaveBeenCalledTimes(1);
});

test('Escape discards the draft',async()=>{
  render(<ShapeTransform elem={elem}/>);
  fireEvent.click(screen.getByRole('button',{name:t.title}));
  const radio = await screen.findByRole('radio',{name:t.warp});
  await waitFor(()=>expect(radio).toBeEnabled());
  fireEvent.click(radio);
  const point = screen.getAllByRole('button',{name:/Control point/})[0];
  fireEvent.keyDown(point,{key:'ArrowDown',shiftKey:true});
  fireEvent.keyDown(point,{key:'Escape'});
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(commit).not.toHaveBeenCalled();
});
