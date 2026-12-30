import { expect, test } from 'claude-code/testing'

const row = (output: unknown) => ({
  plugin: 'inline-image',
  component: 'ToolResult',
  surface: 'terminal',
  requestId: 'call',
  viewport: { columns: 100, rows: 50 },
  props: { tool_use_id: 'call', tool: 'mcp__inline-image__show', output, isErrored: false },
}) as const

const image = (width: number, height: number) => ({ file: `/t/${width}.png`, label: `${width}`, width, height })

test('pictures keep their proportions, fit the width and are never enlarged', async ($, on) => {
  on('state.get', () => ({ value: { value: { width: 8, height: 16 }, version: 1 } }))
  const ui = await $.ui.mount(row(JSON.stringify([image(800, 1200), image(801, 1200), image(1200, 675), image(32, 32)])))
  const sizes = (await ui.findAll({ type: 'Image' })).map(i => [i.props.columns, i.props.rows])
  expect(sizes).toEqual([[30, 23], [30, 22], [30, 8], [4, 2]])
  await ui.unmount()
})

test('an error text is left to the engine', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const ui = await $.ui.mount(row('Cannot open as an image: /x'))
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})
