-- ╭─────────────────────────────────────────────────────────╮
-- │ Scaled gradient headings for render-markdown            │
-- │ H1–H3: Kitty images (Unicode placeholders), Rex/Kitty   │
-- │ H4–H6 (and H1–H3 until the image is ready): gradient    │
-- ╰─────────────────────────────────────────────────────────╯
-- NOTE: build the rasterizer once (macOS, Xcode CLT), then restart nvim:
--   mkdir -p ~/.local/share/nvim/scaled_heading && swiftc -O -module-cache-path "$(mktemp -d)" \
--     ~/.config/nvim/lua/scaled_heading/heading.swift -o ~/.local/share/nvim/scaled_heading/heading

-- config {{{

local M = {}

-- shortcut: cell size measured for Maple Mono in Rex; re-measure after font/zoom/monitor changes
local CELL_W, CELL_H = 19, 42
local FONT = 'MapleMono-CN-Bold'
local LINE_CELLS = { 3, 2, 1.5 } -- image line height in cells for H1–H3
local GRADIENT = { 3, 4, 5, 6, 1, 2 } -- @markup.heading.N colors, left → right
local STEPS = 16
local BIN = vim.fn.stdpath('data') .. '/scaled_heading/heading'
local HAS_BIN = vim.fn.executable(BIN) == 1
local PH = '\u{10EEEE}' -- kitty placeholder; first cell carries the row diacritic, the rest are inferred
local ROW = { '\u{305}', '\u{30D}', '\u{30E}', '\u{310}' }
local ID_BASE = vim.fn.getpid() % 4096 * 4096 -- image ids double as 24-bit fg colors

local query = vim.treesitter.query.parse('markdown', '(atx_heading) @h')
local cache = {} ---@type table<string, false|{ id: integer, lines: string[] }> false = rendering
local next_id = 0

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
-- kitty images {{{

local function transmit(id, png, cols, rows)
    local data, out = vim.base64.encode(png), {}
    for i = 1, #data, 4096 do
        local more = i + 4096 <= #data and 1 or 0
        local ctrl = i == 1
                and ('a=T,U=1,f=100,t=d,q=2,i=%d,c=%d,r=%d,m=%d'):format(
                    id,
                    cols,
                    rows,
                    more
                )
            or ('q=2,m=%d'):format(more)
        out[#out + 1] = '\27_G'
            .. ctrl
            .. ';'
            .. data:sub(i, i + 4095)
            .. '\27\\'
    end
    vim.api.nvim_ui_send(table.concat(out))
end

local function clear()
    local out = {}
    for _, img in pairs(cache) do
        if img then
            out[#out + 1] = ('\27_Ga=d,d=I,i=%d,q=2\27\\'):format(img.id)
        end
    end
    if #out > 0 then vim.api.nvim_ui_send(table.concat(out)) end
    cache = {}
end

local function request(buf, key, text, level, max_w)
    cache[key] = false
    local cmd =
        { BIN, text, FONT, LINE_CELLS[level] * CELL_H, max_w, CELL_W, CELL_H }
    for _, c in ipairs(colors()) do
        cmd[#cmd + 1] = ('#%06x'):format(c)
    end
    vim.system(vim.tbl_map(tostring, cmd), {}, function(res)
        vim.schedule(function()
            if cache[key] ~= false then -- cleared while rendering
                return
            end
            if res.code ~= 0 then
                return vim.notify_once(
                    'scaled_heading: ' .. res.stderr,
                    vim.log.levels.WARN
                )
            end
            local png = res.stdout
            local function u32(i)
                local b1, b2, b3, b4 = png:byte(i, i + 3)
                return ((b1 * 256 + b2) * 256 + b3) * 256 + b4
            end
            local cols, rows = u32(17) / CELL_W, u32(21) / CELL_H -- PNG IHDR width/height, padded to cells
            if rows > #ROW then return end
            next_id = next_id + 1
            local id = ID_BASE + next_id
            transmit(id, png, cols, rows)
            vim.api.nvim_set_hl(0, 'ScaledHeadingImg' .. id, { fg = id })
            local lines = {}
            for r = 1, rows do
                lines[r] = PH .. ROW[r] .. PH:rep(cols - 1)
            end
            cache[key] = { id = id, lines = lines }
            if vim.api.nvim_buf_is_valid(buf) then
                require('render-markdown.api').render({ buf = buf })
            end
        end)
    end)
end

-- }}}
-- handler {{{

---@param ctx render.md.handler.Context
---@return render.md.Mark[]
function M.parse(ctx)
    local marks = {} ---@type render.md.Mark[]
    local win = vim.fn.bufwinid(ctx.buf)
    local info = vim.fn.getwininfo(
        win ~= -1 and win or vim.api.nvim_get_current_win()
    )[1]
    local max_w = (info.width - info.textoff) * CELL_W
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
            if HAS_BIN and level <= #LINE_CELLS then
                -- images can't show inline markup, so drop links' urls and * / ` markers
                local plain = text:gsub('%[(.-)%]%b()', '%1'):gsub('[*`]', '')
                local key = level .. '\0' .. max_w .. '\0' .. plain
                img = cache[key]
                if img == nil then
                    request(ctx.buf, key, plain, level, max_w)
                end
            end
            if img then
                -- replace the whole line (render-markdown moves these virt_lines onto the next visible row),
                -- so inline decorations like link icons can't leak next to the image
                local hl, pad, lines =
                    'ScaledHeadingImg' .. img.id, (' '):rep(sc), {}
                for r, placeholder in ipairs(img.lines) do
                    lines[r] = { { pad, 'Normal' }, { placeholder, hl } }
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
        clear()
        define_gradient()
    end,
})
vim.api.nvim_create_autocmd('VimLeavePre', { callback = clear })

-- }}}

return M
