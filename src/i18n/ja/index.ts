import { browser } from './browser';
import { common } from './common';
import { library } from './library';
import { settings } from './settings';
import { tools } from './tools';

export const ja: Record<string, string> = {
  ...common,
  ...settings,
  ...browser,
  ...library,
  ...tools,
};
