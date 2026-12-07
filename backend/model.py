import requests
from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.tools import tool

@tool()