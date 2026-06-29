#!/usr/bin/env node
import { hello } from '../src/index.js';
console.log(hello(process.argv[2]));
