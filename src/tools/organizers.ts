import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { MealieClient } from '../client.js';
import { DELETE_ANNOTATIONS, READ_ANNOTATIONS, UPDATE_ANNOTATIONS, WRITE_ANNOTATIONS } from './_annotations.js';
import {
  defined,
  defineTool,
  idSchema,
  mergePut,
  type Paginated,
  paginationQuery,
  paginationShape,
  shapePage,
} from './_helpers.js';

const KINDS = [
  { singular: 'category', plural: 'categories', path: '/organizers/categories' },
  { singular: 'tag', plural: 'tags', path: '/organizers/tags' },
  // "tool" alone would read as an MCP tool in a tool list.
  { singular: 'recipe_tool', plural: 'recipe_tools', path: '/organizers/tools' },
];

export function registerOrganizerTools(server: McpServer, client: MealieClient): void {
  for (const kind of KINDS) {
    const label = kind.plural.replace('_', ' ');
    const one = kind.singular.replace('_', ' ');

    defineTool(
      server,
      `list_${kind.plural}`,
      {
        title: `List ${label}`,
        description: `Lists or searches ${label}.`,
        inputSchema: { search: z.string().optional(), ...paginationShape },
        annotations: READ_ANNOTATIONS,
      },
      async (args) =>
        shapePage(await client.get<Paginated>(kind.path, { ...paginationQuery(args), search: args.search })),
    );

    defineTool(
      server,
      `list_unused_${kind.plural}`,
      {
        title: `List unused ${label}`,
        description: `Lists ${label} that no recipe uses.`,
        inputSchema: {},
        annotations: READ_ANNOTATIONS,
      },
      () => client.get(`${kind.path}/empty`),
    );

    defineTool(
      server,
      `create_${kind.singular}`,
      {
        title: `Create ${one}`,
        description: `Creates a ${one}.`,
        inputSchema: { name: z.string().min(1) },
        annotations: WRITE_ANNOTATIONS,
      },
      ({ name }) => client.post(kind.path, { name }),
    );

    defineTool(
      server,
      `rename_${kind.singular}`,
      {
        title: `Rename ${one}`,
        description: `Renames a ${one}.`,
        inputSchema: { id: idSchema, name: z.string().min(1) },
        annotations: UPDATE_ANNOTATIONS,
      },
      ({ id, name }) => mergePut(client, `${kind.path}/${id}`, { name }),
    );

    defineTool(
      server,
      `delete_${kind.singular}`,
      {
        title: `Delete ${one}`,
        description: `Permanently deletes a ${one} and removes it from every recipe.`,
        inputSchema: { id: idSchema },
        annotations: DELETE_ANNOTATIONS,
      },
      async ({ id }) => {
        await client.delete(`${kind.path}/${id}`);
        return { deleted: true, id };
      },
    );
  }

  // Labels group shopping-list items (by aisle, store, ...). Foods point at one via label_id.
  const colorSchema = z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a hex value like #959595')
    .optional();

  defineTool(
    server,
    'list_labels',
    {
      title: 'List labels',
      description:
        'Lists or searches shopping-list labels with their ids and colors. A label is set on a food (create_food / update_food) or on a single shopping item.',
      inputSchema: { search: z.string().optional(), ...paginationShape },
      annotations: READ_ANNOTATIONS,
    },
    async (args) =>
      shapePage(await client.get<Paginated>('/groups/labels', { ...paginationQuery(args), search: args.search })),
  );

  defineTool(
    server,
    'create_label',
    {
      title: 'Create label',
      description: 'Creates a shopping-list label, for example an aisle or a store.',
      inputSchema: { name: z.string().min(1), color: colorSchema.describe('Hex color, such as #959595') },
      annotations: WRITE_ANNOTATIONS,
    },
    ({ name, color }) => client.post('/groups/labels', defined({ name, color })),
  );

  defineTool(
    server,
    'update_label',
    {
      title: 'Update label',
      description: 'Renames a label or changes its color and leaves the other field alone.',
      inputSchema: { id: idSchema, name: z.string().min(1).optional(), color: colorSchema.describe('Hex color') },
      annotations: UPDATE_ANNOTATIONS,
    },
    ({ id, name, color }) => mergePut(client, `/groups/labels/${id}`, defined({ name, color })),
  );

  defineTool(
    server,
    'delete_label',
    {
      title: 'Delete label',
      description: 'Permanently deletes a label. Foods and shopping items that used it are left without a label.',
      inputSchema: { id: idSchema },
      annotations: DELETE_ANNOTATIONS,
    },
    async ({ id }) => {
      await client.delete(`/groups/labels/${id}`);
      return { deleted: true, id };
    },
  );
}
