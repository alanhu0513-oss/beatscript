export class BeatScriptError extends Error {
  constructor(message, line = 1, column = 1, kind = 'SyntaxError') {
    super(message);
    this.name = kind;
    this.line = line;
    this.column = column;
  }
}

const NOTE_AT_START = /^([A-Ga-g][#b]?[0-9])(?![A-Za-z0-9_])/;
const IDENT_START = /[A-Za-z_]/;
const IDENT_PART = /[A-Za-z0-9_]/;
const NUMBER_AT_START = /^-?\d+(?:\.\d+)?/;

export class Lexer {
  constructor(source) {
    this.source = source.replace(/\r\n?/g, '\n');
    this.index = 0;
    this.line = 1;
    this.column = 1;
    this.tokens = [];
  }

  tokenize() {
    while (this.index < this.source.length) {
      const char = this.source[this.index];

      if (char === '\n') {
        this.push('NEWLINE', '\n', this.line, this.column);
        this.advance();
        continue;
      }

      if (char === ' ' || char === '\t') {
        this.advance();
        continue;
      }

      if (char === '/' && this.source[this.index + 1] === '/') {
        while (this.index < this.source.length && this.source[this.index] !== '\n') {
          this.advance();
        }
        continue;
      }

      if (char === '{' || char === '}' || char === '=' || char === '.' || char === '[' || char === ']' || char === '~') {
        const types = {
          '{': 'LBRACE',
          '}': 'RBRACE',
          '=': 'EQUALS',
          '.': 'DOT',
          '[': 'LBRACKET',
          ']': 'RBRACKET',
          '~': 'TILDE',
        };
        this.push(types[char], char, this.line, this.column);
        this.advance();
        continue;
      }

      if ((char >= '0' && char <= '9') || (char === '-' && /[0-9]/.test(this.source[this.index + 1] || ''))) {
        const match = this.source.slice(this.index).match(NUMBER_AT_START);
        this.push('NUMBER', Number(match[0]), this.line, this.column);
        this.advance(match[0].length);
        continue;
      }

      if (/[A-Ga-g]/.test(char)) {
        const match = this.source.slice(this.index).match(NOTE_AT_START);
        if (match) {
          this.push('NOTE', match[1], this.line, this.column);
          this.advance(match[1].length);
          continue;
        }
      }

      if (char === 'x' || char === 'X') {
        let runEnd = this.index;
        while (this.source[runEnd] === char) {
          runEnd += 1;
        }
        const next = this.source[runEnd];
        if (next === undefined || !IDENT_PART.test(next)) {
          while (this.index < runEnd) {
            this.push('IDENT', char, this.line, this.column);
            this.advance();
          }
          continue;
        }
      }

      if (IDENT_START.test(char)) {
        let end = this.index + 1;
        while (end < this.source.length && IDENT_PART.test(this.source[end])) {
          end += 1;
        }
        const value = this.source.slice(this.index, end);
        this.push('IDENT', value, this.line, this.column);
        this.advance(value.length);
        continue;
      }

      throw new BeatScriptError(`Unexpected character "${char}"`, this.line, this.column);
    }

    this.push('EOF', '', this.line, this.column);
    return this.tokens;
  }

  push(type, value, line, column) {
    this.tokens.push({ type, value, line, column });
  }

  advance(count = 1) {
    for (let step = 0; step < count; step += 1) {
      if (this.source[this.index] === '\n') {
        this.line += 1;
        this.column = 1;
      } else {
        this.column += 1;
      }
      this.index += 1;
    }
  }
}

export function tokenize(source) {
  return new Lexer(source).tokenize();
}
