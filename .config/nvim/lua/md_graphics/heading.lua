-- ╭─────────────────────────────────────────────────────────╮
-- │ Scaled gradient headings for render-markdown            │
-- │ H1–H3: Kitty images (see kitty.lua)                     │
-- │ H4–H6 (and H1–H3 until the image is ready): gradient    │
-- ╰─────────────────────────────────────────────────────────╯

-- config {{{

local kitty = require('md_graphics.kitty')

local M = {}

local FONT = 'MapleMono-CN-Bold'
local LINE_CELLS = { 3, 2, 1.5 } -- image line height in cells for H1–H3
local GRADIENT = { 3, 4, 5, 6, 1, 2 } -- @markup.heading.N colors, left → right
local STEPS = 16
local BIN = kitty.bin('heading')
local KEY = 'heading\0'

local query = vim.treesitter.query.parse('markdown', '(atx_heading) @h')

-- }}}
-- gradient {{{

local function colors()
    local function fg(group)
        return vim.api.nvim_get_hl(0, { name = group, link = false }).fg
    end
    local stops = {}
    for i, level in ipairs(GRADIENT) do
        stops[i] = fg('@markup.heading.' .. level) or fg('Title')
    end
    return stops
end

local function define_gradient()
    local stops = colors()
    for k = 0, STEPS - 1 do
        local p = k / (STEPS - 1) * (#stops - 1)
        local i = math.min(math.floor(p), #stops - 2)
        local a, b, t, c = stops[i + 1], stops[i + 2], p - i, 0
        for shift = 16, 0, -8 do
            local x, y =
                bit.band(bit.rshift(a, shift), 255),
                bit.band(bit.rshift(b, shift), 255)
            c = c * 256 + math.floor(x + (y - x) * t + 0.5)
        end
        vim.api.nvim_set_hl(0, 'ScaledHeading' .. k, { fg = c, bold = true })
    end
end

-- }}}
-- handler {{{

---@param ctx render.md.handler.Context
---@return render.md.Mark[]
function M.parse(ctx)
    local marks = {} ---@type render.md.Mark[]
    local max_w = kitty.win_size(ctx.buf) * kitty.CELL_W
    for _, node in query:iter_captures(ctx.root, ctx.buf) do
        local content = node:field('heading_content')[1]
        if content then
            local row, sc = node:child(0):range()
            local _, cs = content:range()
            local level = tonumber(node:child(0):type():match('%d'))
            local text = vim.treesitter
                .get_node_text(content, ctx.buf)
                :gsub('%s+#+%s*$', '') -- closing ###
            local img
            if BIN and level <= #LINE_CELLS then
                -- images can't show inline markup, so drop links' urls and * / ` markers
                local plain = text:gsub('%[(.-)%]%b()', '%1'):gsub('[*`]', '')
                img = kitty.get(
                    ctx.buf,
                    KEY .. level .. '\0' .. max_w .. '\0' .. plain,
                    function()
                        local cmd = {
                            BIN,
                            plain,
                            FONT,
                            LINE_CELLS[level] * kitty.CELL_H,
                            max_w,
                            kitty.CELL_W,
                            kitty.CELL_H,
                        }
                        for _, c in ipairs(colors()) do
                            cmd[#cmd + 1] = ('#%06x'):format(c)
                        end
                        return cmd
                    end
                )
            end
            if img then
                -- replace the whole line (render-markdown moves these virt_lines onto the next visible row),
                -- so inline decorations like link icons can't leak next to the image
                local pad, lines = (' '):rep(sc), {}
                for r, placeholder in ipairs(img.lines) do
                    lines[r] = { { pad, 'Normal' }, { placeholder, img.hl } }
                end
                marks[#marks + 1] = {
                    conceal = true,
                    start_row = row,
                    start_col = 0,
                    opts = { end_row = row, conceal_lines = '' },
                    replace = lines,
                }
            else
                marks[#marks + 1] = {
                    conceal = true,
                    start_row = row,
                    start_col = sc,
                    opts = { end_col = cs, conceal = '' },
                }
                local pos = vim.str_utf_pos(text)
                pos[#pos + 1] = #text + 1
                local n = #pos - 1
                for i = 1, n do
                    local k = n > 1
                            and math.floor(
                                (i - 1) * (STEPS - 1) / (n - 1) + 0.5
                            )
                        or 0
                    marks[#marks + 1] = {
                        conceal = false,
                        start_row = row,
                        start_col = cs + pos[i] - 1,
                        opts = {
                            end_col = cs + pos[i + 1] - 1,
                            hl_group = 'ScaledHeading' .. k,
                        },
                    }
                end
            end
        end
    end
    return marks
end

-- }}}
-- lifecycle {{{

define_gradient()
vim.api.nvim_create_autocmd('ColorScheme', {
    callback = function()
        kitty.clear(KEY) -- colors are baked into the PNGs
        define_gradient()
    end,
})

-- }}}

return M
