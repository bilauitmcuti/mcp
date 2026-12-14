# Bila UiTM Cuti

A skill for answering questions about the UiTM academic calendar and Malaysia public holidays. Ask whether a date is a class day, when lecture week 1 starts, which exams are on a session, or which public holidays fall in a state.

## What this plugin contains

Only a skill. It bundles no MCP server, no credentials and no network code. The skill tells the agent which tool to call, to resolve the current session id first, and to answer with the date, group and activity instead of raw JSON.

## Requirements

The skill calls tools from the Bila UiTM Cuti connector, which you add yourself: `https://mcp.bilauitmcuti.com/mcp`. Setup steps per client are in the [server docs](https://docs.bilauitmcuti.com/mcp-server). The connector uses its own sign-in, which you complete when you add it. This plugin does not configure, request or store any sign-in.

## Data

The plugin itself stores and sends nothing. The calendar is unofficial and is not affiliated with UiTM. Verify dates that matter before you rely on them.
