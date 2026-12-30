import type { Register } from 'claude-code'

type Shown = { file: string; label: string; width: number; height: number }
type Asked = { images: { path: string; label?: string }[] }

const TOOL = 'mcp__inline-image__show'
const PER_LINE = 3
const MAX_ROWS = 30
// shortcut: Rex keeps 128 MiB of images per terminal and blanks the oldest; 1600 px keeps text sharp and allows about 20, raise it if Rex does
const MAX_PX = 1600

function parse(output: unknown): Shown[] | undefined {
  try {
    const shown = JSON.parse(output as string)
    return Array.isArray(shown) && shown.every(s => s.file && s.width && s.height) ? shown : undefined
  } catch {
    return undefined // an error text: the engine draws it
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: 'show',
      title: 'Image',
      isDeferred: false,
      isReadOnly: true,
      description:
        'Show the user pictures directly in the chat. Use it proactively, in any session, to illustrate a point that is clearer shown than told. Not excessively: when words are just as clear, use words. ' +
        'Make the picture first, from the real thing where you can (run it on a temp copy, then capture or render it), never by changing the user\'s own files. Mark the part that matters if it is not obvious. ' +
        'You do not see what this shows, so Read the file first to check it. Then keep the text short and do not repeat what the picture shows. Up to 3 on a line, short labels. ' +
        'In poster work, do not repeat what its preview already shows.',
      inputSchema: {
        type: 'object',
        required: ['images'],
        properties: {
          images: {
            type: 'array',
            minItems: 1,
            maxItems: 9,
            items: {
              type: 'object',
              required: ['path'],
              properties: {
                path: { type: 'string', description: 'Absolute path; any format macOS can open' },
                label: { type: 'string' },
              },
            },
          },
        },
      },
    })
    return next(e)
  })

  on('tool.run', { tool: TOOL }, async ($, e) => {
    const { images } = e as unknown as Asked
    const made = await $.process.run(['mktemp', '-d', '/private/tmp/claude-inline-image.XXXXXX'])
    const dir = made.stdout.trim()
    if (made.exitCode !== 0 || !dir) return { deny: `No temp folder: ${made.stderr}` }

    const shown: Shown[] = []
    for (const [i, { path, label }] of images.entries()) {
      if (!path.startsWith('/')) return { deny: `Not an absolute path: ${path}` }
      const file = `${dir}/${i}.png`
      const size = await $.process.run(['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', path])
      const longest = Math.max(...[...size.stdout.matchAll(/pixel\w+: (\d+)/g)].map(m => Number(m[1])))
      const ran = await $.process.run([
        'sips', '-s', 'format', 'png', ...(longest > MAX_PX ? ['-Z', `${MAX_PX}`] : []), path, '--out', file,
      ])
      const out = await $.process.run(['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', file])
      const [width, height] = [...out.stdout.matchAll(/pixel\w+: (\d+)/g)].map(m => Number(m[1]))
      if (!width || !height) return { deny: `Cannot open as an image: ${path} ${ran.stderr.trim()}` }
      shown.push({ file, label: label ?? '', width, height })
    }

    // An MCP-style result must be text; the drawing below parses it back.
    return { result: JSON.stringify(shown), content: [{ type: 'text', text: `Shown to the user: ${shown.length} image(s).` }] }
  })

  on('ui.render', { component: 'ToolResult', surface: 'terminal', props: { tool: TOOL } }, async ($, e, next) => {
    const shown = parse(e.props.output)
    if (!shown) return next(e)

    const { Box, Image, Text } = $.ui.resolve(e)
    const { value: cell } = await $.state.get({ plugin: 'engine', key: 'cellPixels' })
    const { width: cellWidth, height: cellHeight } = cell ?? { width: 8, height: 16 }
    const aspect = cellHeight / cellWidth
    const room = (e.viewport?.columns ?? 80) - 4
    const lines = Array.from({ length: Math.ceil(shown.length / PER_LINE) }, (_, i) =>
      shown.slice(i * PER_LINE, (i + 1) * PER_LINE))

    return (
      <Box flexDirection="column">
        {lines.map(line => (
          <Box flexDirection="row" gap={2} marginTop={1} paddingLeft={2}>
            {line.map(({ file, label, width, height }) => {
              const widest = Math.min(255, Math.floor((room - 2 * (line.length - 1)) / line.length))
              const columns = Math.max(1, Math.min(widest, Math.ceil(width / cellWidth), Math.round((MAX_ROWS * aspect * width) / height)))
              const rows = Math.max(1, Math.min(MAX_ROWS, Math.round((columns * height) / width / aspect)))
              return (
                <Box flexDirection="column" width={columns}>
                  <Image source={{ file, format: 'png' }} columns={columns} rows={rows} alt={label || file} />
                  {label ? <Text color="inactive" wrap="truncate-end">{label}</Text> : null}
                </Box>
              )
            })}
          </Box>
        ))}
      </Box>
    )
  })
}
