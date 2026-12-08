require('render-markdown').setup({
    file_types = { 'markdown' },
    completions = { lsp = { enabled = true } },
    bullet = { icons = { '' } },
    custom_handlers = {
        markdown = {
            extends = true,
            parse = require('md_graphics.heading').parse,
        },
        markdown_inline = {
            extends = true,
            parse = require('md_graphics.image').parse,
        },
    },
    heading = {
        enabled = false, -- md_graphics.heading takes over
        sign = false,
        position = 'inline',
        icons = { '󰼏  ', '󰼐  ', '󰼑  ', '󰼒  ', '󰼓  ', '󰼔  ' },
    },
    code = {
        left_pad = 2,
        right_pad = 2,
        sign = false,
        width = 'block',
        border = 'thin',

        language_icon = true,
        language_name = false,
        language_border = '',
        language_left = '█',
        language_right = '',
    },
    pipe_table = {
        preset = 'heavy',
        cell = 'trimmed',
        style = 'full',
    },
    checkbox = {
        unchecked = { icon = '󰄱 ' },
        checked = {
            icon = ' ',
            scope_highlight = '@markup.strikethrough',
        },
    },
})
